---
title: "Self-calibrating Gaia RVS"
date: 2026-12-09
tags: ["coffee talk", "Gaia", "spectroscopy", "data-driven models"]
author: "Tom Hilder"
description: "A robust data-driven model of every Gaia DR4 RVS spectrum, the velocity errors it turns up, and how shifting and stacking noise makes fake spectral lines."
summary: "I fit a robust data-driven model to the Gaia DR4 RVS spectra to look for weird objects. The outliers turned out to be velocity errors, and some of Gaia's mean spectra show Ca II lines built from pure noise. Self-calibration can fix both."
cover:
    image: "title_slide.png"
    alt: "Title slide"
    relative: true
note: "Talk"
editPost:
    Text: "CCA Coffee Talk (New York)"

---

#### Links

- [Slides (interactive HTML)](deck/): press `?` for keys
- [Recording](https://youtu.be/eLYGRuEuoAc)

---

#### Abstract

Gaia DR4 gives us mean RVS spectra for hundreds of millions of stars. I fit a robust, data-driven model (robust heteroskedastic matrix factorisation, RHMF) to all of them, hoping to find physically weird objects. Instead, many of the outliers turned out to be stars with wrong radial velocities, including thousands with large Gaia velocities that are consistent with near zero. Worse, shifting each transit by a velocity measured with a template and then stacking can create lines out of noise: some of Gaia's mean spectra show Ca II triplet absorption that is not really there. I show how to self-calibrate the epoch velocities with the same data-driven model, and a simple fix for the noise problem: choose the shifts with one half of the data and stack the other half.

---

#### Key Slide

![Gaia's mean spectrum compared with a stack of pure noise](key_slide.png)
