# KoDB · Mouse Embryo Expression Atlas

[Open the atlas](https://mhrtly.github.io/KoDB/) · [Compare Tent4a and Nanog](https://mhrtly.github.io/KoDB/?genes=Tent4a,Nanog&scale=z)

Search by symbol, synonym, description, versioned or unversioned accession, MGI ID or probe. Press `/` to search. Compare up to six tracks. Selecting a track updates the tables and related probes. Export SVG, 3× PNG or CSV, or print a lab sheet. Everything runs locally in a modern browser with DecompressionStream support. There are no accounts, tracking scripts or remote analysis calls.

## Individual replicates

[Open the Pols / Tent4a replicate sheet](https://mhrtly.github.io/KoDB/?genes=Pols&chart=bars). Select **Replicate bars** for any probe to see all four readings per stage in export order. The horizontal axis adjusts to the probe. The values are log₁₀ intensities displayed to four decimal places. Missing readings keep their positions. The CSV for this view contains both original intensities and their logarithms for the active probe. Choose **Export → Print both pages** for a summary followed by the replicate sheet.

## Data

Hamatani T, Carter MG, Sharov AA, Ko MSH. [Dynamics of global gene expression changes during mouse preimplantation development](https://pubmed.ncbi.nlm.nih.gov/14723852/). *Developmental Cell* 6, 117–131 (2004). [GSE936](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE936), [NIA Mouse 22K GPL870](https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GPL870).

The [ExAtlas](https://kolab.elixirgensci.com/exatlas/) GSE936 export used here contains 21,910 distinct ProbeIDs and 28 intensity columns. Unfertilized, 1cell, 2cell, 4cell, 8cell, Morula and Blastocyst each have four readings in source order. The full GEO series includes other experiments. GEO log ratios and these intensities are different measurements.

* **Identification.** Join by GPL870 OLIGO_NAME, checking repeated spots for identical sequences. Search both orientations of each 60-mer against [GRCm39 RefSeq RNA](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_000001635.27/) with zero or one mismatch. Reconcile with [NCBI mouse Gene](https://ftp.ncbi.nlm.nih.gov/gene/DATA/GENE_INFO/Mammalia/) and [MGI sequence records](https://www.informatics.jax.org/downloads/reports/MRK_Sequence.rpt). Use consistent legacy identifiers when no sequence evidence is available. Gene-level RefSeq search terms may include other transcripts, and historical GenBank labels may conflict with sequence matches. For example, Z00011814-1 matches Tent4a (Pols) despite an inconsistent historical GenBank reference.
* **Coverage.** 9,868 exact, 1,039 one-mismatch and 834 annotation-only assignments yield 11,741 probes for 9,206 genes. Another 1,611 have ambiguous evidence and 8,558 remain unresolved. These probes stay searchable by ID. Assignments are provisional and do not demonstrate hybridization specificity.
* **Statistics.** Treat 14 occurrences of −9999 as missing. Take log₁₀ of individual intensities without additional normalization, then compute means and sample SD. Ordinary one-way ANOVA uses the observed group sizes, 6 factor degrees of freedom and N−7 residual degrees of freedom. Benjamini–Hochberg adjustment covers all probes. These are fresh calculations. The export lacks original NIA summaries or settings, so equivalence with a historical printout is unverified.
* **Exploration.** Standardize the seven stage means with their population SD. Pearson r is the dot product of two standardized profiles divided by seven. Similarity and pattern rankings use float32 summaries. The pattern browser defines its heuristic filters in terms of ratios of geometric means. No causal or mechanistic inference is implied.

## Development and deployment

The complete site lives in `public/`. No JavaScript build step is required.

```sh
python3 scripts/verify.py
python3 -m http.server 8000 --directory public
```

Open [localhost](http://localhost:8000/). GitHub Actions verifies the bundle and deploys this directory to GitHub Pages on pushes to main. All paths are relative. The browser loads the compressed search index and profiles, then fetches detailed rows in groups of 256. The checks recompute statistics independently from bundled replicate values.

## Rebuild annotations and summaries

Use Python 3.12 and the original tab-separated ExAtlas matrix with the stage order above.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r scripts/requirements.txt
.venv/bin/python scripts/build_data.py /path/to/export.txt
.venv/bin/python scripts/verify.py
```

The first build downloads about 570 MB, including the GPL870 family archive. Files and sequence hits are reused in the ignored `cache/` directory. Move that directory aside for a fresh download. Upstream annotations change. [Source checksums](public/data/sources.json) identify this snapshot. Review coverage changes and update these figures before committing new data. Original numeric readings are preserved in the detail chunks and CSV, with missing readings encoded as null or blank.

[Inter font license](public/inter-license.txt). Mouse Genome Informatics (MGI), The Jackson Laboratory, Bar Harbor, Maine. [MGI data citation](https://www.informatics.jax.org/).
