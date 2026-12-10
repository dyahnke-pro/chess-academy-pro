# Research: training the decider (d) and composer (c) — saved 2026-12-10 (David: "Save this research")

Our build = a hand-built network: computers are readable features, his ideas are labels, the firing
rules + decider + composer are the weights. The literature has names for each part:

1. **Concept bottleneck models (CBMs)** — compute human-readable concepts, then decide from them with a
   simple (often sparse linear) model. Recent work adds input-dependent selection: keep a small set of
   concepts per input. = our computers → decider.
   - Koh et al. 2020 (original CBM); Schrodi et al. 2024, "Concept Bottleneck Models Without Predefined
     Concepts" (arxiv 2407.03921); SCOMs, concept selection by mutual information (arxiv 2306.08424).
   - Warning: Margeloiu et al. 2021, "Do Concept Bottleneck Models Learn As Intended?" (arxiv 2105.04289)
     — concepts may not mean what they are named. Ours are board-checked chess facts, which is safer, but
     it is why every fit is tested on held-out games.
2. **Data-to-text generation** — split into CONTENT SELECTION (which facts) and CONTENT PLANNING (which
   order), then realisation (the words). = decider, composer, renderer.
   - Puduppully, Dong, Lapata 2019, "Data-to-Text Generation with Content Selection and Planning"
     (arxiv 1809.00582): two stages, plan first then text.
   - Perez-Beltrachini & Lapata 2018, "Bootstrapping Generators from Noisy Data" (arxiv 1804.06385):
     learns which facts a text expresses from loosely aligned fact–text pairs (multi-instance learning)
     = our gold alignment (his idea ↔ our fact on the same board).
3. **Chess commentary** — Jhamtani et al. 2018 (ACL, 298K move–comment pairs, six commentary
   categories); Zang et al. 2019 (neural engine + generator); Kim et al. 2024, "Concept-guided Chess
   Commentary" (arxiv 2410.20811): expert concepts + language model.

## What it does NOT give us
No paper specifies our recipe. They give the pattern; the specifics are ours to decide and measure:
the label (did he say this fact here), the features (engine swing, top-move gap, phase, novelty,
material, check/capture), the model (one sparse logistic per idea type is the simplest readable choice),
the split (by VIDEO, never by board — boards of one game leak), and the score (precision and recall per
register on held-out videos).

## The recipe we would follow (proposed, not yet decided by David)
1. Decider = classifier per idea type: for every board × fired fact, label = he said it there.
   Sparse logistic on board features. Fit on training videos, tune on a validation set of videos.
2. Composer = learning to rank: learn his order from the order he speaks in on each board.
3. Test once on held-out videos: recall (his ideas said) and precision (what we say is his), per register.
4. Never fit or tune on the held-out videos.
