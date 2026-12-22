# Crease Master 3D — Final Project Checklist

Ordered by **architectural dependency** so completing each item in sequence never breaks or forces rework on previous steps.

---

## Phase 1: Foundation & Geometry (Do First)
*Changes the base stadium dimensions and rendering stability — everything else depends on this.*

- [x] **Black screen (Cricket Sight Screen)** — Large matte-black sight screens behind the boundary at both pitch ends (`+X` and `-X`) so batters have a clean backdrop to spot the ball.
- [x] **Oval shape → Circle shape** — Converted the stadium bowl, stands, boundary line, and 30-yard circle to a larger `R = 48` true circular ground with a solid concrete apron (zero gaps) and clean scoreboard bay.

---

## Phase 2: Field Layout, Dugouts & Fielding Rules
*Built on top of the final circular boundary and 30-yard circle coordinates.*

- [x] **Dugouts** — SRH (batting) & RCB (bowling) dugouts positioned cleanly on the concrete apron behind the circular boundary line with dedicated ad-board bays (no overlap).
- [x] **On the rope** — Boundary fielders positioned accurately along the circular boundary rope (`r ≈ 42.8`).
- [x] **Powerplay fielding rules** — Fielders dynamically arrange inside vs. outside the 30-yard circle based on current overs (Powerplay vs. middle/death overs).

---

## Phase 3: Gameplay Events, Animations & Player Emotions
*Uses the finalized fielder, keeper, and pitch positions.*

- [x] **Add dot balls** — Added `Dot Ball` delivery flow (0 runs, advances over, defensive block/leave animation).
- [x] **Keeper catches by diving** — Wicketkeeper dives sideways for edges and caught-behind dismissals.
- [x] **Catch and run-outs on Trigger Wicket** — `Trigger Wicket` plays bowled, keeper diving catch, or fielder catch dismissals.
- [x] **Sad and angry emotions by players** — Added `sad` and `angry` voxel poses triggered on wickets, play-and-miss, and sixes.
- [x] **Players discussions & captain giving instructions** — Added `Huddle` (`discuss`) mid-over interaction where bowler, keeper, and captain gather near the pitch.

---

## Phase 4: Stadium Crowd & Real Audio
*Synced to the finalized ball, boundary, and wicket animations.*

- [x] **Fans cheering at wicket also** — Visiting RCB (red-shirt) fans in the stands jump and cheer when an SRH wicket falls.
- [x] **Upload real sounds** — Integrated real stadium crowd roar (`crowd-cheer.mp3`) and Sunrisers Hyderabad theme song (`srh-theme.m4a`, playing in parallel on 6s and 50/100 milestones with 1-second smooth fade-out).

---

## Phase 5: Machine Learning & Analytics
*Independent of 3D geometry — expands the prediction engine and insights UI.*

- [x] **ML algorithms comparison** — Added `GET /comparison` in FastAPI + interactive comparison table & bars (Random Forest, Gradient Boosting, Decision Tree, Ridge Regression across IPL, T20I, ODI).
- [x] **Add Analytics** — Added `AnalyticsModal` with live run-rate projection curve, phase-wise scoring breakdown, feature importance bars, and match insights.

---

## Phase 6: Separate Game Modes & Overhauled Graphics (Do Last)
*Isolated camera angles and custom graphics that sit cleanly alongside the main predictor.*

- [x] **LBW Quiz (Fast & Spin)** — Added `LbwQuizModal` with Fast (pace/seam/swing) & Spin (drift/turn) Hawk-Eye top-down + stump-cam views and MCC Law 36 explanations.
- [x] **Play Real Cricket (Batting Only, Separate Camera & New Graphics)** — Added `RealCricketMode` with a behind-the-stumps batting camera, floodlit arcade stadium graphics, pitch delivery marker, timing meter, and 4 shot controls.

---

## Phase 7: Launch Polish, 3D Hover Hotspots, Tutorial & Deployment (Tomorrow)

- [x] **Scoreboard `PREDICTED` starts as `null` (`---`)** — Do not show `132` on initial load; display `---` on the 3D stadium scoreboard until the user clicks **Predict Final Score**.
- [x] **3D Character Hover Pop-Ups & Click-to-Launch** — Just like the SRH Dugout hover prompt:
  - [x] Hover **Main Umpire** → pop-up & click to open **Act Like Umpire**
  - [x] Hover **Leg Umpire** → pop-up & click to open **Act Like Umpire**
  - [x] Hover **Striker Batsman** → pop-up & click to open **Super Over Batting Game**
- [x] **6–7 Step First-Time User Tutorial** — Guided onboarding tour with smooth 3D camera transitions across the stadium (Scoreboard/Pitch → Inputs & LSTM → Simulate & Umpire → Guess Game → SRH Dugout Vault → LBW / Run Out / Super Over).
- [x] **Simulator & Main UI Polish** — Upgrade the simulator buttons and control panels to look cleaner, sharper, and cohesive with the voxel aesthetic.
- [x] **Run Out Live Play: Continuous High-Speed Dive & Recovery (No Freeze Before Decision)** — During live play, do not freeze at `bail_removed_t` (which gives the answer away); have the batter dive at full speed past the crease/wickets, hit the ground, and get back up as the ball hits the stumps and bails fly off, saving the exact bail-removed freeze frame strictly for the post-decision replay.
- [ ] **Zero-Cold-Start Production Deployment (No Render Free Tier)** — Choose & deploy on an always-on host (e.g., **Vercel** for frontend + **Railway / Fly.io / Oracle Cloud Always-Free VM / Hugging Face Spaces** for FastAPI + PyTorch LSTM + SQLite) so fresh users get instant loads with zero inactivity sleep.
