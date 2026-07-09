---
name: design-for-3d-printing
description: Design-for-manufacturing guidance for FDM/FFF 3D printing in standard plastics (PLA, PETG, ABS/ASA, carbon-fiber-filled, TPU). Use when designing, reviewing, or advising on printable parts — wall thickness, orientation, tolerances, holes, threads, inserts, snap-fits, flexures, supports, bridging, warping, aesthetics, and machine elements. Assumes a 0.4 mm nozzle at 0.2 mm layer height unless told otherwise.
---

# Design for 3D Printing (FDM/FFF, Standard Plastics)

Authoritative guidance for designing parts that print reliably and perform well on
consumer/prosumer **fused-filament (FDM/FFF)** printers using standard engineering
plastics. Adapted from Rahix's "Design for 3D printing" (https://blog.rahix.de/design-for-3d-printing/)
and generalized with material-specific practice.

Apply these rules when authoring CAD, writing/generating model code (OpenSCAD,
CadQuery, build123d, etc.), reviewing a design for printability, or answering
"how do I print this" questions. When a rule involves a number, state the number and
the assumption behind it; when the user's printer or material differs, adjust and say so.

---

## 0. Baseline assumptions

Unless the user says otherwise, assume the **"portable design"** target — a part that
prints on *any* reasonable, well-calibrated FDM machine without per-printer tuning:

| Parameter | Assumed value |
|---|---|
| Process | FDM / FFF (not SLA/SLS/MJF) |
| Nozzle diameter | 0.4 mm |
| Layer height | 0.2 mm |
| Calibration | No significant steps/mm error, no axis skew, e-steps tuned |
| Capability | Reliable bridging, working overhangs to ~45°, decent bed adhesion |

If any of these differ (0.6 mm nozzle, 0.1 mm layers, an out-of-the-box uncalibrated
machine, resin), call it out and re-derive the affected numbers.

**The central inversion:** traditional (subtractive/molded) manufacturing optimizes to
*minimize volume*. FDM should optimize to **minimize surface area** — that's where the
extruder spends time and where perimeters (the strength and the cost) live. Infill is
mostly air. So: design **voluminous**, not thin; don't add cutouts to "save material."

---

## 1. Material selection (standard plastics)

Pick the material *before* finalizing geometry — wall thickness, warp mitigation, and
overhang behavior all depend on it.

| Material | Use it for | Watch out for |
|---|---|---|
| **PLA** | Prototypes, jigs, display parts, tight-tolerance fits. Stiff, easy, low warp, best dimensional accuracy. | Low heat resistance (~50–60 °C softening), brittle/creeps under sustained load. Not for car interiors, near motors, or outdoors in sun. |
| **PETG** | Functional parts needing toughness + some heat/chemical resistance; watertight-ish parts. | Stringy; oozes; poor bridging; sticks *too* well to smooth beds (use release/texture). Slightly worse fine-detail accuracy than PLA. |
| **ABS / ASA** | Heat- and impact-resistant functional parts; ASA for UV/outdoor. Vapor-smoothable (acetone, ABS). | **Warps badly** — needs an enclosure, heated bed (90–110 °C), brim/mouse-ears. Fumes (ventilate). ASA over ABS whenever UV exposure matters. |
| **CF-filled** (PLA-CF, PETG-CF, Nylon-CF, etc.) | Stiffer, more dimensionally stable, matte finish, less warp than the base resin. Great for structural brackets. | **Abrasive → needs a hardened steel/ruby nozzle.** Fiber does *not* add interlayer (Z) strength; parts stay anisotropic. Reduced elongation → more brittle. Keep dry. |
| **TPU (flexible)** | Living hinges, gaskets, grips, bumpers, straps. | Prints slow; needs direct-drive; hard to bridge/overhang; design for flat orientation. Harder shores (95A) print easier than soft. |
| **Nylon (PA)** | Wear parts, gears, high-fatigue flexures. | Hygroscopic — **must dry**, warps, needs high temps + adhesive/garolite bed. |

Cross-cutting material notes:
- **Anisotropy is universal.** Every FDM part is far weaker between layers (Z) than
  within a layer (XY). Fillers don't fix this. Orientation (Section 2) is the single
  biggest lever on strength.
- **Hygroscopic filaments (PETG, Nylon, TPU, most CF/composites) must be dried** — wet
  filament pops, strings, and prints weak.
- **Warp scales with heated-bed temp and part footprint.** PLA barely warps; ABS/Nylon
  warp a lot. Warp mitigation (Section 4.4) matters more the further right you go in the table.

---

## 2. Strength & orientation (the biggest lever)

**R2.1 — Align tensile load parallel to the layers.** A load pulling *across* layer lines
(peeling them apart in Z) is the weak case; loads carried *within* the XY plane are ~3×
stronger. This includes **bending**, which puts one face in tension. Orient so the
tension side runs along, not across, the layers.

**R2.2 — Split a part when no single orientation is good.** If different loads want
different orientations, print the piece in several parts, each optimally oriented, and
join with dovetails / interlocks / screws. Trade print-orientation compromise for an
assembly step.

**R2.3 — Strength lives in the perimeters, not the infill.** For a stronger part, **add
walls/perimeters** (or increase wall count) before you raise infill %. Perimeters are
continuous extrusions carrying load; infill is a sparse lattice. Three or four walls
beats bumping infill from 20 % to 50 % for most load cases, using less material.

**R2.4 — Guide forces on the shortest, straightest path.** Keep the load path short and
direct through solid material. **Fillet interior corners** — sharp reentrant corners are
stress concentrators and crack initiation sites. Round them.

**R2.5 — Use large cross-sections; prefer thick over thin.** Because infill is nearly
free (air), *volume is cheap but surface is expensive* — the opposite of machining. Don't
copy machined I-beams and thin ribs; prefer chunky square/rectangular sections. Doubling
a beam's height quadruples its bending stiffness at almost no print-time cost.

**Wall-thickness rules of thumb (0.4 mm nozzle):**
- Minimum printable wall ≈ 0.8 mm (2 perimeters). Below that is fragile/gappy.
- Structural walls: **≥ 1.2–2.0 mm** (3–5 perimeters).
- Make walls an integer multiple of line width (0.4/0.8/1.2/1.6 mm) so the slicer fills
  them solidly with no thin gap or gap-fill wiggle.

---

## 3. Holes, edges & tolerances

### 3.1 Standard FFF tolerances (0.4 mm nozzle, 0.2 mm layers, calibrated)
- Expect roughly **±0.1 mm per surface** from nozzle/extrusion effects — a slot ends up
  ~0.2 mm off across two walls.
- **Holes print undersized** (nozzle drag pulls the perimeter inward). Oversize holes by
  ~0.1–0.2 mm on the model, or drill/ream to final size for anything precise.
- Tolerance does **not** grow predictably with dimension — a 100 mm feature isn't 10× less
  accurate than a 10 mm one; per-surface error dominates.
- Supported/support-touching faces are **±0.2–0.4 mm worse** — avoid supports on any
  toleranced surface.

### 3.2 Chamfers vs. fillets on edges
- **Edges parallel to the bed (top/bottom transitions):** use **45° chamfers**. Consistent
  overhang angle → predictable layer stepping, no drooping. A 45° chamfer under any
  overhanging feature removes the need for support.
- **Edges perpendicular to the bed (vertical corners):** use **fillets**. They let the
  toolhead keep a constant speed around the corner (less ringing/overshoot) and improve
  accuracy.

### 3.3 Horizontal holes (axis parallel to bed)
Circular horizontal holes droop at the top because the top is an unsupported bridge.
- **Small holes (≤ ~4 mm):** shape as a **teardrop** with a 90° apex on top — self-supporting.
- **Large holes (≥ ~10 mm):** give the top a flat "roof," and raise that roof **~0.4 mm
  above** the ideal circle to compensate for bridge sag so the printed opening ends round.

### 3.4 Vertical holes (axis perpendicular to bed)
Print round, but the **seam** (perimeter start/stop) lands somewhere on the wall and costs
tolerance (±0.4 mm blob/gap). Add a **teardrop with a ~120° concave corner** (or a small
notch) to *pin the seam* to a chosen, out-of-the-way spot. See R3.5.

### 3.5 Seam placement.
When tolerance or appearance matters, add a **deliberate sharp concave corner or small
notch** on the profile so the slicer parks the seam there instead of on a functional
surface.

### 3.6 Motion-friendly geometry.
Design so the toolhead can move smoothly. **Sharp convex corners force full
decel/accel** and hurt accuracy; **fillets and chamfers let the head flow**, improving both
tolerance and surface finish.

---

## 4. Precision, fits & warping

### 4.1 "If you can't make it precise, make it adjustable."
FDM can't reliably hit sub-0.1 mm, so design in adjustment instead of chasing tolerance:
- **Oblong/slotted holes** — coarse position range, easy; hard to fine-tune below ~1 mm.
- **Opposing screws** — fine bidirectional adjustment; needs access to both sides.
- **Screw + spring/flexure** — easy one-direction fine adjustment.
- **Shim stacks** — for small, seldom-changed offsets.

### 4.2 Engineering fits — avoid circular interference fits
- **Don't use a round hole for a press/interference fit.** A circle can only accommodate
  an oversized pin by stretching in tension (it splits). Use a **hexagon or square hole**
  instead — the flats **bend elastically** to grip. Bonus: a hex hole hides the seam in a corner.
- **Crush ribs** for a **single-assembly** press fit: small ribs that **deform plastically**
  on insertion to eat the tolerance band. Undersize the ribs by ~0.2 mm; oversize the bore
  by ~0.4 mm. *Not reusable* — the crushed ribs don't spring back.
- **Grip fins** for a **reusable** press fit: thin fins that **deform elastically**, so they
  survive many assembly cycles.

### 4.3 Clearances for mating / print-in-place
- General moving-fit / print-in-place clearance: **≥ 0.3 mm** between any two surfaces
  that must not fuse. Loose sliding fit: 0.4–0.5 mm. Tight-but-free: 0.15–0.25 mm (tune per printer).

### 4.4 Warp prevention
Warping comes from differential cooling/shrinkage; it's worst on big flat footprints and
sharp corners, and worst in ABS/Nylon.
- **Make parts voluminous with smooth, rounded surfaces — the ideal anti-warp shape is a
  sphere.** Round the footprint corners; avoid large thin flat plates.
- **Round or chamfer the bottom corners** where the part meets the bed (biggest warp
  leverage point).
- **Enclosure + high bed temp** for ABS/ASA/Nylon; keep drafts off.
- **Brim** for adhesion; **mouse-ears** (R6.9) on sharp corners of warpy prints.

---

## 5. Process optimization: supports & bridges

### 5.1 Avoid support material.
Supports cost post-processing, waste filament, leave rough supported faces, and add
±0.2–0.4 mm error. Every geometry choice that removes a support is a win. Techniques:
- **R5.1 Tilt/rotate to print overhangs as ~45° faces.** Rotating a boxy part ~45° onto a
  diagonal often turns unsupported overhangs into printable slopes and kills long bridges
  (may need a brim for the smaller footprint).
- **R5.2 Split the part** where no orientation removes the support; reassemble.
- **R5.3 Sacrificial single-layer bridges** to close internal overhangs (e.g. an
  upside-down counterbore): print one bridging layer across the gap, then cut/drill it out
  after printing.

### 5.2 Bridging tricks (support-free internal geometry)
- **Overhanging counterbore ("stacked bridge" trick).** To print a counterbore facing
  *down*: after the bore depth, lay **layer 1** as two parallel bridge strips (say
  left↔right), **layer 2** as two strips rotated 90° (top↔bottom), then from **layer 3** the
  full round hole prints cleanly on that woven foundation — no supports, no post-processing.
- **Sequential/stacked bridging.** Bridges can be printed *on top of* other bridges. Each
  lower bridge cools and stiffens before the next loads it, letting you build surprisingly
  complex internal geometry with zero support.

### 5.3 Material efficiency
- **Keep surface area minimal; design voluminous. Do NOT add cutouts to save material.**
  A pocket adds two new surfaces (walls + floor) that the extruder must trace — it can
  *increase* print time (20 %+ in real cases) while barely reducing filament. Remove
  material only where it removes surface, not where it adds it.

### 5.4 Bed adhesion & release
- **Mouse-ears (R6.9):** model small 0.5–1 mm-tall discs at sharp corners; they add
  holding area and **snap off cleanly** — better than a sliced brim you have to peel.
- **Mass production:** *reduce* bed-contact area for easy part removal, but keep enough
  footprint that the part can't tip mid-print.

---

## 6. Functional integration ("complexity is free")

### 6.1 Cable management — zip-tie channels
Integrate a small hollow loop to route a zip tie without extra hardware. Rough sizing:
~2 mm channel bore, ~3 mm wide, ~2 mm deep. **Orient it so perimeters don't merely bridge
across the channel opening** — a bridged-only wall rips out under tie tension.

### 6.2 Flexures (built-in elastic motion)
- **Use flexures instead of hinges/bearings** where a small elastic motion suffices.
- **Design them to deform *elastically only*** in use. Thin → more travel; **stack several
  thin flexures** for stiffness without losing range; **snake/serpentine** the flexure to
  add travel length.
- **Give every flexure a hard end-stop** so it physically can't be bent past its elastic
  limit → effectively unlimited cycles.

### 6.3 Clips & snap-fits
- **Design for minimal clip deflection.** Less travel = less strain = longer life. Accept a
  higher engagement force in exchange for durability. Fillet the base of the cantilever
  (highest-stress point).
- **Orient the clip so its bending load runs along layers**, not peeling across them.
- **Provide a release path** for form-locking clips — a slot/lip a screwdriver can reach to
  disengage them non-destructively.

### 6.4 Print-in-place mechanisms
- **≥ 0.3 mm clearance** between all independently-moving surfaces (R4.3).
- Support floating sub-parts on **break-away surfaces** — thin sacrificial connections that
  print as one body and are snapped/cut free afterward.

### 6.5 Living hinges
- Print **flat on the bed**, hinge as a **single thin layer / few perimeters** in-plane.
  You **cannot reliably bridge** a living hinge across a gap — it must sit on the bed.
- A living hinge works by **plastic** deformation at the crease; PP and TPU flex best, PLA
  cracks after few cycles. For many cycles, use TPU or a designed flexure (6.2) instead.

---

## 7. Machine elements: screws, threads, inserts, embeds

### 7.1 Screwed connections
- **Design for the longest practical screw.** A long screw keeps the joint in
  **compression** (plastic's strong mode) instead of tension, and needs more turns to reach
  yield → far harder to strip by over-tightening.
- **Lock dynamically-loaded screws** (vibration/shock) with threadlocker, nylon lock-nuts,
  or a secondary mechanical lock — plastic preload relaxes and backs out on its own.
- Add a proper **counterbore/spotface** so the head seats flat; put a washer under the head
  to spread load on soft plastic.

### 7.2 Threads directly in plastic
- **Tapped threads:** cut with a metal tap for a quick low-reuse joint; needs adequate wall
  and hole diameter; strips if over-torqued or cycled often.
- **Rib thread-forming:** model crush-rib geometry (with a tapered lead-in) so a screw forms
  its own thread on insertion — no tap, no post-processing, low reuse.
- **Modeled (printed) threads:** fine for coarse, large-pitch threads (bottle-cap style);
  keep pitch ≥ ~1.5–2 mm and expect play. Not for fine machine threads.

### 7.3 Heat-set threaded inserts (the robust default)
- **Best strength + reusability** for threads in plastic: a brass insert melted in with a
  soldering iron; survives dozens of assembly cycles. **Prefer these** for anything screwed
  together repeatedly.
- Size the boss hole to the insert's spec (slightly tapered/undersized). Give a **generous
  boss wall** around it so molten plastic has somewhere to flow.
- **Limitation:** don't rely on inserting into the *underside* of a hole that already has an
  insert from the top — molten plastic intrudes. Design one insert per boss access.

### 7.4 Captive nuts
- **Sideface pocket:** rectangular slot in the part's side, nut slides in horizontally.
- **Backface pocket:** hex pocket at the screw's *exit* face, nut drops in vertically.
- Lets a long screw clamp through the whole part. **Downside:** the nut can fall out during
  assembly unless you insert it **mid-print** (pause) or trap it.

### 7.5 Embedded hardware ("insert during print")
Pause the print at a chosen layer, drop in a **nut, magnet, bearing, metal mesh, threaded
rod, or clear window**, then resume to encase it permanently.
- Eliminates separate fastening; great for magnets and captive nuts.
- **Downside:** permanent — replacing the part means destroying it. Design the pause layer
  so the pocket is fully accessible when the print stops.

---

## 8. Appearance & finish

### 8.1 Complex/organic shape is free.
Curves, ergonomic grips, and organic forms cost no more to print than a box. Use them for
comfort and looks — there's no "machining time" penalty.

### 8.2 Shadow lines / labyrinth seams
Hide an imperfect mating seam by designing a **deliberate 0.5–1 mm recessed gap** at the
joint (a "shadow line"). A single or double lip turns the seam into a clean labyrinth; on
angled lids, keep an **even offset gap with internal alignment ribs** so it stays centered.

### 8.3 Surface texture (to look less printed)
- **Textured PEI bed** → texture on the bottom face only.
- **Fuzzy skin** → roughens vertical walls, hides layer stepping, and feels good on grips/handles.
- Vapor smoothing (acetone for ABS) for glossy watertight ABS parts.

### 8.4 Text & symbols
- **Prefer engraved (cut-in) over embossed (raised) text** — it prints cleaner, especially small.
- **Orient text on a *vertical* wall** when possible so it prints as part of the perimeters
  (max detail). Text on the top face is fine but coarser.
- **Minimum stroke width ~0.6 mm; engrave depth ~0.5 mm.** Thinner strokes vanish into line width.

---

## 9. Vase (spiralize) mode

Single continuous spiral perimeter, no discrete layers.
- **Pros:** ~100 % of time is extrusion (no travel/seam waste), **no seams**, no stringing,
  very fast, very light.
- **Cons:** **weak** (one wall thick); large flat/single-curved surfaces are the weakest.
- **R9.1 Add beading/fluting** — ribs or corrugations pressed into the surface dramatically
  raise bending stiffness (sheet-metal-forming logic) at almost no extra material.
- Keep the cross-section a single closed loop at every height; branches/holes break the spiral.

---

## 10. Quick pre-print review checklist

When reviewing or generating a design, check:
1. **Orientation** — is the main tensile/bending load *along* the layers? (§2.1)
2. **Supports** — can a tilt/split/bridge trick remove them? (§5) Any toleranced face on support?
3. **Walls** — ≥ 3 perimeters on structural walls; integer × line width? (§2.5)
4. **Holes** — horizontal holes teardropped/roofed; vertical holes seam-controlled;
   precise bores oversized or reamed? (§3)
5. **Fits** — no round press-fits; hex/square + crush-ribs/grip-fins; ≥0.3 mm on moving parts? (§4)
6. **Warp** — rounded footprint, chamfered bottom corners; enclosure/brim for ABS/Nylon? (§4.4)
7. **Threads** — heat-set inserts for reusable joints; long screws in compression, locked
   if dynamic? (§7)
8. **Stress risers** — interior corners filleted; clip/flexure bases radiused? (§2.4, §6.3)
9. **Surface, not volume** — no material-saving cutouts that add surface area? (§0, §5.3)
10. **Material fit** — chosen plastic survives the part's heat/UV/load/wear environment? (§1)
