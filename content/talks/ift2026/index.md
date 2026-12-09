---
title: "Metric-Gaussian Stochastic Localisation"
date: 2026-11-25
tags: ["conference", "variational inference", "Bayesian inference", "NIFTy"]
author: "Tom Hilder"
description: "MGSL: posterior sampling by stochastic localisation with MGVI inner fits, for large non-Gaussian unimodal posteriors."
summary: "MGVI and geoVI struggle with non-linear models of several interacting latent fields. I present MGSL, which draws independent posterior samples by stochastic localisation, using MGVI to approximate each localised posterior."
cover:
    image: "title_slide.png"
    alt: "Title slide"
    relative: true
note: "Talk"
editPost:
    URL: "https://indico.dzastro.de/event/15/"
    Text: "Information Field Theory 2026 (Görlitz)"

---

#### Links

- [Slides (interactive HTML)](deck/): press `?` for keys
- [Code (mgsl)](https://github.com/TomHilder/mgsl)
- [Conference website](https://indico.dzastro.de/event/15/)

---

#### Abstract

Models with several interacting latent fields and a non-linear likelihood are hard for metric Gaussian variational inference (MGVI) and geoVI, which often fit poorly even to data drawn from the prior. Metric Gaussian Stochastic Localisation (MGSL) instead draws independent posterior samples by stochastic localisation: each sample follows its own path from the prior to the posterior, and MGVI approximates the localised posterior along the way. MGSL captures global non-Gaussianity in unimodal posteriors, costs roughly linear in the number of parameters, and its samples are embarrassingly parallel. I show it against NUTS and geoVI on a field observed through noisy signs and on emission-line maps, and discuss where it breaks and what is still unknown.

---

#### Key Slide

![MGSL and geoVI posterior bands compared with the exact NUTS posterior](key_slide.png)
