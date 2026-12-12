"""Independently check distributed data using Python's standard library."""
import gzip
import json
import math
import statistics
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / 'public/data'


def read(name):
    with gzip.open(ROOT/f'{name}.gz') as stream:
        return json.load(stream)


def check(actual, expected, tolerance=1e-9):
    assert math.isclose(actual, expected, rel_tol=tolerance, abs_tol=1e-28), (actual,expected)


def main():
    meta = read('index')
    assert len(set(r[0] for r in meta)) == len(meta) == 21910
    example = next(r for r in meta if r[0]=='Z00011814-1')
    assert example[1]=='Tent4a' and {'Pols','Papd7'} <= set(example[3])
    assert 'NM_198600' in example[4] and example[8]=='60/60'
    with gzip.open(ROOT/'profiles.gz') as src:
        block = src.read()
    assert len(block) == 40*len(meta)
    missing, tests = 0, []
    for i in range(len(meta)):
        if i%256 == 0:
            chunk = read(i//256)
        means, sd, stats, raw = chunk[i%256]
        assert len(raw) == 28 and len(means)==len(sd)==7
        missing += raw.count(None)
        groups = [[math.log10(x) for x in raw[j:j+4] if x is not None] for j in range(0,28,4)]
        values = sum(groups,[])
        grand = statistics.fmean(values)
        between = within = 0
        for j, group in enumerate(groups):
            mean = statistics.fmean(group)
            check(means[j],mean)
            check(sd[j],statistics.stdev(group))
            between += len(group)*(mean-grand)**2
            within += sum((v-mean)**2 for v in group)
        d = len(values)-7
        f = between*d/(6*within)
        # Survival function F(6,d) = I_x(d/2,3), a three-term polynomial times x^(d/2).
        x, a = d/(d+6*f), d/2
        p = x**a * (1 + a*(1-x) + a*(a+1)/2*(1-x)**2)
        for actual, expected in zip(stats[:5],[between,within,d,f,p]):
            check(actual,expected)
        tests.append((p,stats[5]))
        profile = struct.unpack_from('<10f',block,i*40)
        center,scale = statistics.fmean(means),statistics.pstdev(means)
        for j in range(7):
            assert abs(profile[j]-(means[j]-center)/scale)<1e-6
        check(profile[7],f,1e-6)
        check(profile[8],stats[5],1e-6)
        check(profile[9],max(means)-min(means),1e-6)
    assert missing==14
    adjusted = 1
    for i,(p,q) in enumerate(sorted(tests,reverse=True)):
        adjusted = min(adjusted,p*len(tests)/(len(tests)-i))
        check(q,adjusted)
    print(f'Passed all {len(meta)} probes and {len(meta)*7} stage summaries, {missing} missing readings.')


if __name__ == '__main__':
    main()
