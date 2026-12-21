# CINDER 05-01 · Engine Lab R1

For direct use, open the offline HTML inside the research/05-01 folder in a full browser. Math audit contains the original engine and proposed solver as read-only source views. The same folder includes the editable JavaScript, audit and test evidence. See its README for controls, measurements, caveats and reproduction.

## Continue in Git

The included Git bundle contains the unmodified master at 33f79f2 and review branch feature/05-unified-simulation at 5a185bd. The earlier planning-only commit eb34bb6 was absent from the supplied export. The owner decisions are copied into the research directory. The bundle is independent of any existing checkout. In this extracted directory, create a new checkout with the following command.

```sh
git clone --branch feature/05-unified-simulation review.bundle CINDER-05-review
```

The review branch adds files only under research/05-01. It does not modify the game, the original catalog, Graphify or production math. The Git bundle includes the history present in the supplied ZIP. No master merge or upstream push was performed on the game.

The standalone research directory beside the bundle is a convenience copy. If you clone the bundle, edit inside the clone to track changes.
