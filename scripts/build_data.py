"""Build the static KoDB atlas from a GSE936 ExAtlas export and public annotations."""
import argparse
import csv
import gzip
import hashlib
import itertools
import json
import re
import shutil
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

import ahocorasick
import numpy as np
from scipy.stats import f, false_discovery_control

ROOT = Path(__file__).resolve().parents[1]
CACHE, OUT = ROOT / "cache", ROOT / "public/data"
NCBI = 'https://ftp.ncbi.nlm.nih.gov/'
PLATFORM = NCBI + 'geo/platforms/GPLnnn/GPL870/'
ASSEMBLY = 'GCF_000001635.27_GRCm39'
SOURCES = {
    'GPL870_family.soft.gz': PLATFORM + 'soft/GPL870_family.soft.gz',
    'GPL870.annot.gz': PLATFORM + 'annot/GPL870.annot.gz',
    'gene_info.gz': NCBI + 'gene/DATA/GENE_INFO/Mammalia/Mus_musculus.gene_info.gz',
    'MRK_Sequence.rpt': 'https://www.informatics.jax.org/downloads/reports/MRK_Sequence.rpt',
    'mouse.fa.gz': NCBI + f'genomes/all/GCF/000/001/635/{ASSEMBLY}/{ASSEMBLY}_rna.fna.gz',
}
STAGES = ['Unfertilized','1cell','2cell','4cell','8cell','Morula','Blastocyst']
CHUNK = 256


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def download():
    CACHE.mkdir(exist_ok=True)
    for name, url in SOURCES.items():
        path = CACHE / name
        if not path.exists():
            print('Fetching', name, flush=True)
            tmp = path.with_suffix('.part')
            with urllib.request.urlopen(url, timeout=120) as response, tmp.open('wb') as out:
                shutil.copyfileobj(response, out)
            tmp.replace(path)


def read_matrix(path):
    with path.open() as source:
        rows = csv.reader(source, delimiter='\t')
        for row in rows:
            if row == ['!series_matrix_table_begin']:
                break
        if next(rows) != ['ProbeID'] + [s for s in STAGES for _ in range(4)]:
            raise ValueError('Unexpected sample order')
        data = list(itertools.takewhile(lambda r: r[0] != '!series_matrix_table_end', rows))
    probes = [r[0] for r in data]
    raw = np.array([r[1:] for r in data], dtype=float)
    assert raw.shape == (21910, 28) and len(set(probes)) == len(probes)
    assert np.all(np.isfinite(raw) & ((raw > 0) | (raw == -9999)))
    print(f'{len(probes)} probes × 7 stages × 4 replicates. Missing: {(raw == -9999).sum()}')
    return probes, raw.reshape(-1,7,4)


def platform(name):
    # Stop before the very large sample tables in the family archive.
    with gzip.open(CACHE / name, 'rt', encoding='latin1') as file:
        for line in file:
            if line.startswith('!platform_table_begin'):
                break
        next(file)
        for line in file:
            if line.startswith('!platform_table_end'):
                break
            yield line.rstrip('\r\n').split('\t')


def align(oligos):
    # Index both halves on both strands. At most one mismatch guarantees
    # one half will be exact. Always verify the entire 60-mer.
    fingerprint = digest(CACHE/'mouse.fa.gz') + digest(CACHE/'GPL870_family.soft.gz')
    saved = CACHE / ('hits-v1-' + fingerprint + '.json')
    if saved.exists():
        return json.loads(saved.read_text())
    print('Checking 60-mers against GRCm39 transcripts…', flush=True)
    seeds = defaultdict(list)
    for probe, row in oligos.items():
        seq = row[13]
        assert len(seq) == 60
        for strand in (seq, seq.translate(str.maketrans('ACGT', 'TGCA'))[::-1]):
            for offset in (0, 30):
                seeds[strand[offset:offset+30]].append((probe, strand, offset))
    index = ahocorasick.Automaton()
    for key, entries in seeds.items():
        index.add_word(key, entries)
    index.make_automaton()
    hits = defaultdict(dict)
    with gzip.open(CACHE/'mouse.fa.gz', 'rt') as fasta:
        for header, lines in itertools.groupby(fasta, lambda s: s.startswith('>')):
            if header:
                title = next(lines)
                acc = title[1:].split('.')[0]
                names = re.findall(r'\(([^()]+)\)', title)
                continue
            transcript = ''.join(s.strip() for s in lines)
            for end, entries in index.iter(transcript):
                for probe, seq, offset in entries:
                    start = end - 29 - offset
                    if start < 0 or start+60 > len(transcript):
                        continue
                    window = transcript[start:start+60]
                    diff = 0 if window == seq else sum(a != b for a,b in zip(window,seq))
                    if diff <= 1 and (acc not in hits[probe] or diff < hits[probe][acc][0]):
                        hits[probe][acc] = [diff, names[-1] if names else '']
    saved.write_text(json.dumps(hits))
    return hits


def annotate(probes):
    oligos = {}
    for r in platform('GPL870_family.soft.gz'):
        if r[8].startswith('Z'):
            assert oligos.setdefault(r[8], r)[13] == r[13]
    assert set(oligos) == set(probes)
    hits = align(oligos)
    geo = {r[0]:r[3].split('///') for r in platform('GPL870.annot.gz')}
    genes, mgi, symbols = {}, {}, {}
    aliases, seqs, refs = defaultdict(set), defaultdict(set), defaultdict(set)
    with gzip.open(CACHE/'gene_info.gz','rt') as file:
        for r in csv.reader(file, delimiter='\t', quoting=csv.QUOTE_NONE):
            if r[0] != '10090':
                continue
            gid, symbol = r[1:3]
            syn = [] if r[4]=='-' else r[4].split('|')
            match = re.search(r'MGI:MGI:(\d+)',r[5])
            mid = 'MGI:'+match[1] if match else ''
            genes[gid] = (symbol,r[8],syn,mid)
            symbols[symbol] = gid
            if mid:
                mgi[mid] = gid
            for alias in syn:
                aliases[alias].add(gid)
    with (CACHE/'MRK_Sequence.rpt').open() as file:
        for r in csv.reader(file, delimiter='\t', quoting=csv.QUOTE_NONE):
            if r[0] not in mgi or r[2]!='O':
                continue
            gid = mgi[r[0]]
            for i in (10,11):
                for acc in filter(None,r[i].split('|')):
                    acc = acc.partition('.')[0]
                    seqs[acc].add(gid)
                    if i == 11:
                        refs[gid].add(acc)
    result = []
    for probe in probes:
        row = oligos[probe]
        gb = list(filter(None,row[9].split(',')))
        old, legacy = row[14:16]
        matches = hits.get(probe,{})
        targets = set()
        for acc, (_, label) in matches.items():
            targets.update(seqs.get(acc, ()))
            if label in symbols:
                targets.add(symbols[label])
            elif not seqs.get(acc):
                targets.update(aliases.get(label, {'?'}))
        ids = targets
        gid = ''
        basis = 'Unresolved'
        if len(targets)==1 and '?' not in targets:
            gid = next(iter(targets))
            basis = '60/60' if any(d == 0 for d,_ in matches.values()) else '59/60'
        elif targets:
            basis = 'Ambiguous'
        else:
            # Without sequence evidence only accept a single consistent identity.
            ids = {g for g in [old,*geo.get(row[0],[])] if g in genes}
            for acc in gb:
                ids.update(seqs.get(acc.partition('.')[0],()))
            if legacy in symbols:
                ids.add(symbols[legacy])
            elif legacy and not ids:
                ids.update(aliases.get(legacy,()))
            if len(ids)==1:
                gid = next(iter(ids))
                basis = 'Annotation only'
            elif ids:
                basis = 'Ambiguous'
        symbol, desc, syn, mid = genes.get(gid, ('','',[],''))
        if legacy and legacy!=symbol and gid and (gid in aliases.get(legacy,()) or old==gid):
            syn = sorted(set(syn+[legacy]))
        # RefSeq accessions are gene-level search terms. GenBank is historical.
        accessions = sorted(refs[gid].union(matches)) if gid else sorted(matches)
        candidates = sorted(genes[g][0] for g in ids if g in genes) if not gid else []
        result.append([probe,symbol,desc,syn,accessions,gb,mid,gid,basis,legacy,row[10],candidates])
    counts = Counter(r[8] for r in result)
    mapped = [r for r in result if r[1]]
    print(counts)
    print(f'{len(mapped)} mapped ({len(mapped)/len(probes):.1%}), {len(set(r[1] for r in mapped))} genes, '
          f'{sum(bool(r[3]) for r in mapped)} probes with aliases')
    return result


def analyze(raw):
    logs = np.log10(np.where(raw == -9999,np.nan,raw))
    n = np.isfinite(logs).sum(axis=2)
    assert n.min() >= 2
    means, sd = np.nanmean(logs,axis=2), np.nanstd(logs,axis=2,ddof=1)
    grand = np.nanmean(logs, axis=(1,2))
    ssf = (n*(means-grand[:,None])**2).sum(axis=1)
    sse = ((n-1)*sd**2).sum(axis=1)
    df = n.sum(axis=1)-7
    stat = (ssf/6)/(sse/df)
    p = f.sf(stat,6,df)
    q = false_discovery_control(p,method='bh')
    z = (means-means.mean(axis=1,keepdims=True))/means.std(axis=1,keepdims=True)
    return means,sd,np.column_stack([ssf,sse,df,stat,p,q]),z


def compressed(name, data):
    if not isinstance(data,bytes):
        data = json.dumps(data,separators=(',',':'),allow_nan=False).encode()
    (OUT/name).write_bytes(gzip.compress(data,compresslevel=7,mtime=0))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('matrix', type=Path)
    path = parser.parse_args().matrix
    probes, raw = read_matrix(path)
    download()
    meta = annotate(probes)
    means,sd,stats,z = analyze(raw)
    OUT.mkdir(parents=True,exist_ok=True)
    compressed('index.gz',meta)
    summary = np.column_stack([z,stats[:,3],stats[:,5],np.ptp(means,axis=1)])
    compressed('profiles.gz',summary.astype('<f4').tobytes())
    for i in range(0,len(probes),CHUNK):
        chunk = []
        for j in range(i,min(i+CHUNK,len(probes))):
            reps = [None if v==-9999 else v for v in raw[j].ravel().tolist()]
            chunk.append([means[j].tolist(),sd[j].tolist(),stats[j].tolist(),reps])
        compressed(f'{i//CHUNK}.gz',chunk)
    manifest = {k:digest(CACHE/k) for k in SOURCES}
    manifest['matrix'] = digest(path)
    (OUT/'sources.json').write_text(json.dumps(manifest,indent=2)+'\n')
    print('Total bytes:',sum(p.stat().st_size for p in OUT.iterdir()))


if __name__ == '__main__':
    main()
