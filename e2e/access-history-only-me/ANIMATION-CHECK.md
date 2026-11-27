# Settled dialog contrast measurements

The Mac run of `f3d5ed87` reached O11 with the product's filename-collision alias. Its dark-theme failure
screenshot shows the New folder dialog partway through its opening fade. Axe measured that transient
opacity; a separate settled measurement was clean. The independent test author agrees that visibility
alone was insufficient for this contrast assertion.

The shared `readable` helper now waits for fonts, a rendered frame, and the finite animations on the dialog,
its descendants and its ancestors before running axe. Infinite animations are excluded so a spinner cannot
block measurement. This changes the measurement point without reducing the contrast threshold or suppressing
violations. H19's geometry/overflow assertion is unchanged.

Verification: the actual wait code was extracted from the spec and exercised in local Chromium with opening
animations on a dialog and its ancestor plus an infinite child animation. It finished after both opening
animations, observed opacity 1 on both elements, and left the infinite animation running. The browser-harness
TypeScript check passes. This isolated verification is not a claim that the full Mac O11 rerun passes.

The reported H19 overflow in the existing Add people row remains a product failure. The product filename
collision and local licensed browser dependencies remain separate prerequisites for full-app reruns.
