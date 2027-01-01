# VeriFresh

## Problem
Receiving staff at small grocers and produce distributors decide in minutes whether to accept a delivery. When produce arrives in poor condition, the evidence is often a loose phone photo with no agreed grade and no proof of when it was recorded, which makes a claim against the supplier easy to contest.

## Evidence
- Assumption: needs validation via 2-3 interviews with people who receive produce deliveries.
- Prototype signal only: judges at Sunhacks 2025 praised the market fit of the original shopper-focused version. That is not evidence for this user.

## Users
- **Primary**: the person receiving a produce delivery at a small grocer or distributor, standing at the dock with a phone.
- **Secondary**: the supplier contact who opens the shared report.
- **Not for**: shoppers, food-safety inspectors, or large chains with existing quality systems.

## Hypothesis
We believe **a photo-based condition grade with a tamper-evident report** will **make delivery disputes quicker to raise and harder to contest** for **small grocers and distributors**.
We'll know we're right when **receivers we interview say they would send this report to a supplier in place of what they send today**. Target: TBD, needs validation via interviews.

## Success Metrics
| Metric | Target | How measured |
|---|---|---|
| Time from opening the demo to a finished report | Under 60 seconds with a sample photo | Timed run on the live site |
| Agreement with human labels (fresh / semi-fresh / rotten) | Report the measured number; no target until a baseline exists | Held-out sample of a public labeled dataset |
| Poor produce graded "good" | Report the measured number; the most costly error | Same test |
| Altered records detected | 100% of tampering cases in the test suite | Automated tests |

## Scope
**MVP**: photograph or upload one item from a delivery, get a visible-condition grade with the defects seen, accept or reject it with a reason, and share a report link that shows whether the record has been altered. A visitor can do this without signing up.

**Fixed rules**
- The app grades *visible condition only*. It never says food is safe to eat.
- A person makes the accept or reject decision. The AI grade is advice, and the report shows when the two differ.
- If a photo can't be graded, the app says so. It never invents a grade.
- Accuracy is only claimed once measured, and always with the dataset and sample size.

**Out of scope**
- Payments and credits: the report supports a claim, it does not settle one.
- Supplier accounts: a link is enough to test the idea.
- Shelf-life predictions: a single photo can't support them.
- Temperature sensors: need hardware.
- App store release: a web link is what a reviewer will open.

## Delivery Milestones
| # | Milestone | Outcome | Status | Plan |
|---|---|---|---|---|
| 1 | Working inspection | A receiver can go from photo to shared report | complete | [plan](../plans/verifresh-mvp.plan.md) |
| 2 | Measured accuracy | The app states how often it agrees with human labels | complete: 205 of 300 | [plan](../plans/verifresh-mvp.plan.md) |
| 3 | Live demo | Anyone can try it from a link | complete: [live site](https://verifresh-0xba.onrender.com) | [plan](../plans/verifresh-mvp.plan.md) |
| 4 | User validation | 2-3 receiver interviews confirm or change the direction | pending | - |

## Open Questions
- [ ] What do receivers send suppliers today, and what gets a claim refused?
- [ ] Is one photo per item enough, or does a claim need several?
- [ ] Which produce types matter most to the first users?

## Risks
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| The grade is wrong and trusted anyway | Medium | High | Human decides; defects are shown; accuracy is published |
| Internal rot is invisible in a photo | High | Medium | State the limit in the app and the report |
| Public demo runs up AI costs | Medium | Medium | Daily limits; sample results are reused |
| Whoever runs the database rewrites the whole history | Low | High | The shared link carries the record's fingerprint, so a rewrite no longer matches |
| The problem is not painful enough | Medium | High | Milestone 4 before investing past the demo |

---
*Status: approved direction (decisions locked 2026-12-31). Problem and user need are still assumptions.*
