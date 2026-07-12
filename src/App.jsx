import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Check, X, Plus, Trash2, ChevronRight, ChevronDown, Dumbbell, UtensilsCrossed, ClipboardList, DollarSign, RotateCcw, Loader2, Flame, Info, BookOpen, Bell } from "lucide-react";

// ---------------------------------------------------------------------------
// Storage helpers
// ---------------------------------------------------------------------------
const load = async (key, fallback) => {
  try {
    const r = await window.storage.get(key);
    return r ? JSON.parse(r.value) : fallback;
  } catch {
    return fallback;
  }
};
const save = async (key, value) => {
  try {
    await window.storage.set(key, JSON.stringify(value));
  } catch (e) {
    console.error("save failed", key, e);
  }
};

const uid = () => Math.random().toString(36).slice(2, 10);
const todayStr = () => new Date().toISOString().slice(0, 10);
const round25 = (n) => Math.round(n / 2.5) * 2.5;

// ---------------------------------------------------------------------------
// Grocery price estimation — local price-per-unit reference table.
// This is NOT a live web lookup (artifacts can't browse arbitrary grocery
// sites). It's a best-effort estimate from common US grocery pricing that the
// user can override per ingredient.
// ---------------------------------------------------------------------------
const PRICE_TABLE = [
  { match: /chicken breast/i, unit: "lb", price: 2.57 }, // verified Walmart.com, Jul 2026
  { match: /chicken thigh/i, unit: "lb", price: 2.49 },
  { match: /ground beef|beef 90|beef 93/i, unit: "lb", price: 5.49 },
  { match: /steak|sirloin|ribeye/i, unit: "lb", price: 8.99 },
  { match: /tilapia|white fish|cod/i, unit: "lb", price: 6.99 },
  { match: /salmon/i, unit: "lb", price: 9.99 },
  { match: /egg white/i, unit: "carton (16oz)", price: 3.99 },
  { match: /egg/i, unit: "dozen", price: 1.47 }, // verified Walmart.com Great Value, Jul 2026
  { match: /rice/i, unit: "lb", price: 0.89 },
  { match: /oats?|oatmeal/i, unit: "lb", price: 1.29 },
  { match: /sweet potato/i, unit: "lb", price: 1.19 },
  { match: /potato/i, unit: "lb", price: 0.79 },
  { match: /pasta|noodle/i, unit: "lb", price: 1.39 },
  { match: /bread/i, unit: "loaf", price: 2.99 },
  { match: /fairlife/i, unit: "52oz jug", price: 5.99 },
  { match: /milk/i, unit: "gal", price: 3.79 },
  { match: /greek yogurt|yogurt/i, unit: "32oz tub", price: 4.99 },
  { match: /cottage cheese/i, unit: "16oz tub", price: 3.49 },
  { match: /whey|protein powder/i, unit: "2lb tub", price: 29.99 },
  { match: /broccoli/i, unit: "lb", price: 1.99 },
  { match: /spinach/i, unit: "5oz bag", price: 2.99 },
  { match: /mixed veg|frozen veg/i, unit: "12oz bag", price: 1.79 },
  { match: /banana/i, unit: "lb", price: 0.59 },
  { match: /apple/i, unit: "lb", price: 1.49 },
  { match: /berries|blueberr|strawberr/i, unit: "12oz", price: 3.49 },
  { match: /olive oil/i, unit: "16.9oz", price: 8.49 },
  { match: /peanut butter|almond butter/i, unit: "16oz jar", price: 4.49 },
  { match: /almond|walnut|cashew|nuts/i, unit: "lb", price: 7.99 },
  { match: /avocado/i, unit: "each", price: 1.29 },
  { match: /tortilla/i, unit: "pack", price: 3.29 },
  { match: /cheese/i, unit: "8oz", price: 3.29 },
  { match: /honey/i, unit: "12oz", price: 5.49 },
];
function estimatePrice(name) {
  const hit = PRICE_TABLE.find((p) => p.match.test(name));
  if (hit) return hit;
  return { unit: "unit", price: 2.5, guessed: true };
}

// ---------------------------------------------------------------------------
// Workout program presets
// each exercise: { name, sets, reps (target), rir (target), note }
// programs with % based work (Smolov) use "pct" instead of fixed weight
// ---------------------------------------------------------------------------
const PROGRAMS = {
  mentzer: {
    label: "Mike Mentzer — Heavy Duty",
    style: "1 top set to failure per exercise, low volume, high intensity",
    durationWeeks: null,
    weeklySchedule: null, // individualized frequency, not calendar-fixed — see structureNotes
    pairingLogic: "Exercises are grouped by body region purely to keep sessions brief — there's no antagonist-superset logic here. Each muscle gets one all-out set and the session is over.",
    structureNotes: "Not a fixed-length block. Frequency is individualized — Mentzer had clients train a given muscle every 4–10 days, sometimes longer — and you run it indefinitely, cutting frequency/volume further if progress stalls.",
    days: [
      { day: "Chest / Back", exercises: [
        { name: "Incline Press", sets: 1, reps: 8, rir: 0 },
        { name: "Flat Flye", sets: 1, reps: 10, rir: 0 },
        { name: "Weighted Pull-up", sets: 1, reps: 6, rir: 0 },
        { name: "Cable Row", sets: 1, reps: 8, rir: 0 },
      ]},
      { day: "Legs", exercises: [
        { name: "Leg Press", sets: 1, reps: 10, rir: 0 },
        { name: "Leg Extension", sets: 1, reps: 10, rir: 0 },
        { name: "Lying Leg Curl", sets: 1, reps: 10, rir: 0 },
        { name: "Standing Calf Raise", sets: 1, reps: 12, rir: 0 },
      ]},
      { day: "Shoulders / Arms", exercises: [
        { name: "Machine Shoulder Press", sets: 1, reps: 8, rir: 0 },
        { name: "Lateral Raise", sets: 1, reps: 10, rir: 0 },
        { name: "Barbell Curl", sets: 1, reps: 8, rir: 0 },
        { name: "Triceps Pressdown", sets: 1, reps: 10, rir: 0 },
      ]},
    ],
  },
  cutler: {
    label: "Jay Cutler — High Volume",
    style: "Bodypart split, high volume, moderate-heavy loads",
    durationWeeks: 8,
    weeklySchedule: [{ dayIndex: 0 }, { dayIndex: 4 }, { dayIndex: 1 }, { rest: true }, { dayIndex: 3 }, { dayIndex: 2 }, { rest: true }], // 3-on/1-off/2-on/1-off, back & legs each followed by a rest day
    philosophy: "Volume drives growth. Many sets per muscle from multiple angles create both mechanical tension and metabolic stress; short 30-60s rest keeps intensity high without needing near-max loads, which is part of why Cutler rarely trained to true failure.",
    pairingLogic: "Classic one-muscle-per-day bodypart split so each gets a complete, high-volume session. Back and legs — the hardest to recover from — are each followed by a rest day.",
    structureNotes: "Traditionally cycled in ~8-week blocks: volume builds up gradually across the block, then the block restarts with adjusted exercise selection or split to keep providing new stimulus.",
    days: [
      { day: "Chest", exercises: [
        { name: "Flat Barbell Press", sets: 4, reps: 10, rir: 2 },
        { name: "Incline DB Press", sets: 4, reps: 10, rir: 2 },
        { name: "Machine Flye", sets: 3, reps: 12, rir: 1 },
        { name: "Dips", sets: 3, reps: 12, rir: 1 },
      ]},
      { day: "Back", exercises: [
        { name: "Deadlift", sets: 3, reps: 6, rir: 2 },
        { name: "Wide Pulldown", sets: 4, reps: 10, rir: 2 },
        { name: "Barbell Row", sets: 4, reps: 10, rir: 2 },
        { name: "Seated Cable Row", sets: 3, reps: 12, rir: 1 },
      ]},
      { day: "Legs", exercises: [
        { name: "Back Squat", sets: 4, reps: 8, rir: 2 },
        { name: "Leg Press", sets: 4, reps: 12, rir: 1 },
        { name: "Leg Extension", sets: 3, reps: 15, rir: 1 },
        { name: "Lying Leg Curl", sets: 4, reps: 12, rir: 1 },
        { name: "Calf Raise", sets: 4, reps: 15, rir: 1 },
      ]},
      { day: "Shoulders", exercises: [
        { name: "Seated DB Press", sets: 4, reps: 10, rir: 2 },
        { name: "Lateral Raise", sets: 4, reps: 12, rir: 1 },
        { name: "Rear Delt Flye", sets: 3, reps: 15, rir: 1 },
        { name: "Barbell Shrug", sets: 3, reps: 12, rir: 1 },
      ]},
      { day: "Arms", exercises: [
        { name: "Barbell Curl", sets: 4, reps: 10, rir: 1 },
        { name: "Incline DB Curl", sets: 3, reps: 12, rir: 1 },
        { name: "Close Grip Bench", sets: 4, reps: 10, rir: 1 },
        { name: "Overhead Rope Extension", sets: 3, reps: 12, rir: 1 },
      ]},
    ],
  },
  arnold: {
    label: "Arnold — Golden Era",
    style: "Antagonist pairing, high frequency, high volume",
    durationWeeks: null,
    weeklySchedule: [{ dayIndex: 0 }, { dayIndex: 1 }, { dayIndex: 2 }, { dayIndex: 0 }, { dayIndex: 1 }, { dayIndex: 2 }, { rest: true }], // Mon-Sat through the 3-day rotation twice, Sunday off
    philosophy: "Chases the pump and total training density. Pairing antagonist muscle groups (chest/back, biceps/triceps) lets one side actively rest while the other works, packing far more total volume into a session than straight sets would allow.",
    pairingLogic: "Push/pull antagonist supersets — bench press into rows, curls into close-grip presses. Since the two muscles oppose each other, one recovers while the other is under load, keeping rest periods short and density high.",
    structureNotes: "Classic 6-day split — Chest&Back / Shoulders&Arms / Legs, each trained twice a week, Sunday off — run continuously as a lifestyle split rather than a numbered block. Built for someone with excellent recovery capacity; scale volume down if it isn't you.",
    days: [
      { day: "Chest / Back", exercises: [
        { name: "Flat Bench Press", sets: 5, reps: 8, rir: 2 },
        { name: "Wide Pull-up", sets: 5, reps: 8, rir: 2 },
        { name: "Incline DB Press", sets: 4, reps: 10, rir: 1 },
        { name: "T-Bar Row", sets: 4, reps: 10, rir: 1 },
        { name: "DB Pullover", sets: 3, reps: 12, rir: 1 },
      ]},
      { day: "Shoulders / Arms", exercises: [
        { name: "Standing Barbell Press", sets: 5, reps: 8, rir: 2 },
        { name: "Lateral Raise", sets: 4, reps: 10, rir: 1 },
        { name: "Barbell Curl", sets: 5, reps: 8, rir: 1 },
        { name: "Close Grip Bench", sets: 5, reps: 8, rir: 1 },
      ]},
      { day: "Legs", exercises: [
        { name: "Back Squat", sets: 5, reps: 8, rir: 2 },
        { name: "Leg Press", sets: 4, reps: 12, rir: 1 },
        { name: "Walking Lunge", sets: 3, reps: 12, rir: 1 },
        { name: "Leg Curl", sets: 4, reps: 12, rir: 1 },
        { name: "Calf Raise", sets: 5, reps: 15, rir: 1 },
      ]},
    ],
  },
  smolov: {
    label: "Smolov (Full 13-Week)",
    style: "Squat-specialization peaking cycle — see phase notes",
    durationWeeks: 13,
    weeklySchedule: [{ dayIndex: 0 }, { rest: true }, { dayIndex: 1 }, { rest: true }, { dayIndex: 2 }, { dayIndex: 3 }, { rest: true }], // Mon/Wed/Fri/Sat, matching the classic base-mesocycle schedule. Other phases (switching, intense) run at a different frequency — see structureNotes.
    philosophy: "A squat-specialization peaking cycle: extreme, escalating squat frequency and tonnage force a rapid strength adaptation by deliberately overreaching, then taper into a new max. Built for a lifter who has plateaued and needs a shock to the system, not for continuous year-round use.",
    pairingLogic: "Squat only, up to 4x/week during the base mesocycle — no other lifts share the recovery budget, because spreading volume elsewhere would blunt the adaptation this much squat frequency is designed to force.",
    structureNotes: "5 fixed phases over 13 weeks: 2-week intro, 4-week base mesocycle (4x/week, tonnage climbs weekly), 2-week active-recovery switching phase, 4-week intense mesocycle (heavy singles/triples up to ~95%+), 1-week taper before retesting your max.",
    days: [
      { day: "Base Meso — Mon", exercises: [{ name: "Back Squat", sets: 4, reps: 9, rir: 2, note: "70%" }] },
      { day: "Base Meso — Wed", exercises: [{ name: "Back Squat", sets: 5, reps: 7, rir: 1, note: "75%" }] },
      { day: "Base Meso — Fri", exercises: [{ name: "Back Squat", sets: 7, reps: 5, rir: 1, note: "80%" }] },
      { day: "Base Meso — Sat", exercises: [{ name: "Back Squat", sets: 10, reps: 3, rir: 0, note: "85%" }] },
      { day: "Switching — Speed", exercises: [{ name: "Back Squat (speed)", sets: 4, reps: 3, rir: 3, note: "50-60%" }] },
      { day: "Intense Meso", exercises: [{ name: "Back Squat", sets: 4, reps: 4, rir: 1, note: "80-95%, see week chart" }] },
    ],
  },
  smolov_jr: {
    label: "Smolov Jr (3-Week)",
    style: "Squat or bench, 4 days/week, repeatable with a rest week between runs",
    durationWeeks: 3,
    weeklySchedule: [{ dayIndex: 0 }, { dayIndex: 1 }, { rest: true }, { dayIndex: 2 }, { dayIndex: 3 }, { rest: true }, { rest: true }], // Mon/Tue/Thu/Fri, rest Wed/Sat/Sun
    philosophy: "A compressed, repeatable version of Smolov's base-mesocycle logic: the same escalating-tonnage approach aimed at a fast strength spike on one lift, without the 13-week commitment.",
    pairingLogic: "Single lift, 4x/week — same reasoning as full Smolov's base block, just shorter and usually applied to squat or bench.",
    structureNotes: "3-week block, repeatable with a rest week in between; typically produces a smaller but much faster strength gain than the full 13-week program.",
    days: [
      { day: "Day 1", exercises: [{ name: "Squat or Bench", sets: 6, reps: 6, rir: 1, note: "70%" }] },
      { day: "Day 2", exercises: [{ name: "Squat or Bench", sets: 7, reps: 5, rir: 1, note: "75%" }] },
      { day: "Day 3", exercises: [{ name: "Squat or Bench", sets: 8, reps: 4, rir: 1, note: "80%" }] },
      { day: "Day 4", exercises: [{ name: "Squat or Bench", sets: 10, reps: 3, rir: 0, note: "85%" }] },
    ],
  },
  bulldog: {
    label: "Alexander Bromley — Bullmastiff",
    style: "4-day powerbuilding block, base phase then peak phase, 3-week waves, AMRAP auto-regulation",
    durationWeeks: 18,
    weeklySchedule: [{ dayIndex: 0 }, { dayIndex: 1 }, { rest: true }, { dayIndex: 2 }, { dayIndex: 3 }, { rest: true }, { rest: true }], // Mon/Tue/Thu/Fri, rest Wed/Sat/Sun
    philosophy: "Build a wide base of strength and muscle first, then sharpen it into a peak. The base phase uses higher volume and sub-max loads to build work capacity and size; the peak phase drops volume and pushes intensity toward a new 1RM. AMRAP sets auto-regulate the weekly weight jump instead of guessing.",
    pairingLogic: "Each day's main lift is paired with a developmental variation of its 'opposite' movement pattern — squat day also does a deadlift-pattern variation, deadlift day does a squat-pattern variation, bench and overhead press mirror each other the same way — so every movement pattern still gets trained twice a week without needing a 5th day.",
    structureNotes: "Two 9-week phases (base, then peak), each built from three 3-week waves. Within a wave, the AMRAP-driven load climbs for 3 sessions then resets. Across the peak phase's three waves, main-lift intensity climbs roughly 80% → 90%+ of your 1RM.",
    days: [
      { day: "Day 1 — Squat", exercises: [
        { name: "Back Squat", sets: 4, reps: 6, rir: 2, amrap: true, mainLift: "Back Squat" },
        { name: "Deadlift Variation (Deficit/RDL)", sets: 3, reps: 8, rir: 2 },
        { name: "Leg Curl", sets: 3, reps: 12, rir: 1 },
      ]},
      { day: "Day 2 — Bench", exercises: [
        { name: "Bench Press", sets: 4, reps: 6, rir: 2, amrap: true, mainLift: "Bench Press" },
        { name: "Overhead Press Variation", sets: 3, reps: 8, rir: 2 },
        { name: "Triceps Pressdown", sets: 3, reps: 12, rir: 1 },
      ]},
      { day: "Day 3 — Deadlift", exercises: [
        { name: "Deadlift", sets: 4, reps: 6, rir: 2, amrap: true, mainLift: "Deadlift" },
        { name: "Squat Variation (Front Squat)", sets: 3, reps: 8, rir: 2 },
        { name: "Back Extension", sets: 3, reps: 12, rir: 1 },
      ]},
      { day: "Day 4 — Overhead Press", exercises: [
        { name: "Overhead Press", sets: 4, reps: 6, rir: 2, amrap: true, mainLift: "Overhead Press" },
        { name: "Bench Variation (Close Grip)", sets: 3, reps: 8, rir: 2 },
        { name: "Barbell Curl", sets: 3, reps: 12, rir: 1 },
      ]},
    ],
  },
};

// ---------------------------------------------------------------------------
// Program week/phase tracking — computes "Week N of program" and, where the
// source material defines one, which phase/wave you're in, from a stored
// per-program start date. Ongoing methodologies (Mentzer/Cutler/Arnold) don't
// have a fixed total, so they report elapsed weeks instead of a countdown.
// ---------------------------------------------------------------------------
function weeksSince(startDate) {
  if (!startDate) return null;
  const start = new Date(startDate + "T00:00:00");
  const now = new Date();
  const diffDays = Math.floor((now - start) / 86400000);
  return Math.max(1, Math.floor(diffDays / 7) + 1);
}

function getProgramWeekInfo(programKey, startDate) {
  const program = PROGRAMS[programKey];
  const elapsed = weeksSince(startDate);
  if (!elapsed) return null;
  if (programKey === "smolov") {
    const w = Math.min(elapsed, 13);
    let phase;
    if (w <= 2) phase = "Introductory microcycle";
    else if (w <= 6) phase = "Base mesocycle";
    else if (w <= 8) phase = "Switching cycle";
    else if (w <= 12) phase = "Intense mesocycle";
    else phase = "Taper — retest your max";
    return { week: w, totalWeeks: 13, label: `Week ${w} of 13 — ${phase}`, done: elapsed > 13 };
  }
  if (programKey === "smolov_jr") {
    const w = ((elapsed - 1) % 3) + 1;
    const cycle = Math.floor((elapsed - 1) / 3) + 1;
    return { week: w, totalWeeks: 3, label: `Cycle ${cycle}, week ${w} of 3`, done: false };
  }
  if (programKey === "bulldog") {
    const w = Math.min(elapsed, 18);
    const phase = w <= 9 ? "base" : "peak";
    const phaseWeek = phase === "base" ? w : w - 9;
    const wave = Math.ceil(phaseWeek / 3);
    const weekInWave = ((phaseWeek - 1) % 3) + 1;
    return {
      week: w, totalWeeks: 18, phase, wave, weekInWave,
      label: `Week ${w} of 18 — ${phase === "base" ? "Base" : "Peak"} phase, wave ${wave}, week ${weekInWave} of 3`,
      done: elapsed > 18,
    };
  }
  // Ongoing methodologies — no fixed countdown
  if (programKey === "cutler") {
    const block = Math.floor((elapsed - 1) / 8) + 1;
    const weekInBlock = ((elapsed - 1) % 8) + 1;
    return { week: elapsed, totalWeeks: null, label: `Block ${block}, week ${weekInBlock} of 8 (ongoing)`, done: false };
  }
  return { week: elapsed, totalWeeks: null, label: `Week ${elapsed} (ongoing methodology)`, done: false };
}

// Bullmastiff phase-based main-lift prescription. The AMRAP auto-regulation
// (amrapNextSessionWeight) drives week-to-week jumps WITHIN a wave; this
// table only supplies the STARTING %1RM at the top of each new wave (or when
// no logged history exists yet for the current wave).
function bullmastiffPrescription(phase, wave) {
  if (phase === "base") return { pct: 0.65, reps: 6 };
  const table = { 1: { pct: 0.80, reps: 5 }, 2: { pct: 0.85, reps: 4 }, 3: { pct: 0.90, reps: 3 } };
  return table[wave] || table[1];
}

// ---------------------------------------------------------------------------
// Next-weight calculator: uses an Epley-style RIR-adjusted e1RM to project
// the weight for the next set at a target rep/RIR combo.
// e1RM = weight * (1 + (reps + RIR) / 30)
// nextWeight = e1RM / (1 + (targetReps + targetRIR) / 30), rounded to 2.5
// ---------------------------------------------------------------------------
function nextSetWeight({ weight, reps, rir, targetReps, targetRir }) {
  if (!weight || !reps) return null;
  const e1rm = weight * (1 + (reps + (rir ?? 0)) / 30);
  const raw = e1rm / (1 + (targetReps + (targetRir ?? rir ?? 0)) / 30);
  return round25(raw);
}

// ---------------------------------------------------------------------------
// AMRAP week-to-week progression — mirrors Bromley's actual Bullmastiff/BASE
// method: on a 4x6+ scheme, add 1% of your working weight (as a 1RM proxy)
// to NEXT SESSION's weight for every rep beyond the target you hit on the
// final AMRAP set. This is a between-session suggestion, not a within-session
// one — it only fires off the AMRAP (last) set of a marked exercise.
// ---------------------------------------------------------------------------
function amrapNextSessionWeight({ weight, reps, targetReps }) {
  if (!weight || !reps) return null;
  const extraReps = reps - targetReps;
  return round25(weight * (1 + 0.01 * extraReps));
}

// Simple volume-trend hint: looks at the last few logged AMRAP performances
// for an exercise and suggests whether to add/hold/trim a set next block —
// advisory only, doesn't auto-change the program structure.
function volumeTrendHint(history) {
  if (history.length < 2) return null;
  const recent = history.slice(-3);
  const avgExtra = recent.reduce((s, h) => s + h.extraReps, 0) / recent.length;
  if (avgExtra >= 4) return { text: "Consistently smashing the AMRAP target — consider adding a set next block.", tone: "up" };
  if (avgExtra <= -1) return { text: "Missing the AMRAP target lately — consider holding weight or trimming a set.", tone: "down" };
  return { text: "Right around target — current set count looks appropriate.", tone: "flat" };
}

// ---------------------------------------------------------------------------
// Cost of one meal = sum of its ingredient price estimates.
// ---------------------------------------------------------------------------
const mealCost = (meal) => (meal.ingredients || []).reduce((s, i) => s + (Number(i.price) || 0), 0);

// ---------------------------------------------------------------------------
// TDEE — Mifflin-St Jeor
// ---------------------------------------------------------------------------
const ACTIVITY_MULTIPLIERS = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  athlete: 1.9,
};
function calcTDEE({ sex, weightLb, heightIn, age, activity }) {
  const kg = weightLb * 0.453592;
  const cm = heightIn * 2.54;
  const bmr = sex === "male" ? 10 * kg + 6.25 * cm - 5 * age + 5 : 10 * kg + 6.25 * cm - 5 * age - 161;
  return Math.round(bmr * (ACTIVITY_MULTIPLIERS[activity] || 1.4));
}

// ---------------------------------------------------------------------------
// Meal-combo suggestion engine.
// Greedy heuristic (not a true optimizer): repeatedly picks whichever
// affordable meal, if added, best balances the *remaining* macro targets
// (lowest variance across how proportionally it consumes protein/carb/fat/
// calories relative to what's left), while respecting the remaining budget.
// Good enough for "here's a combo that's in the right ballpark" — not a
// guarantee of the mathematically optimal fit.
// ---------------------------------------------------------------------------
function suggestCombo({ meals, target, budget, maxMeals = 6, jitter = 0 }) {
  if (!meals.length) return { chosen: [], remaining: target, totalCost: 0 };
  let remaining = { calories: target.calories, protein: target.protein, carbs: target.carbs, fat: target.fat };
  let remainingBudget = budget;
  const chosen = [];

  for (let step = 0; step < maxMeals; step++) {
    if (remaining.calories <= 100) break;
    const candidates = meals.filter((m) => mealCost(m) <= remainingBudget + 0.005);
    if (!candidates.length) break;

    let best = null;
    let bestScore = Infinity;
    for (const m of candidates) {
      const cal = m.calories || 0;
      if (cal <= 0) continue;
      if (cal > remaining.calories * 1.35 && remaining.calories > 150) continue; // don't blow past calorie target
      const ratios = ["calories", "protein", "carbs", "fat"].map((k) => {
        const r = remaining[k] > 0 ? (m[k] || 0) / remaining[k] : (m[k] || 0) > 0 ? 1 : 0;
        return r;
      });
      const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
      const variance = ratios.reduce((a, b) => a + (b - mean) ** 2, 0) / ratios.length;
      const score = variance + (Math.random() * jitter);
      if (score < bestScore) { bestScore = score; best = m; }
    }
    if (!best) break;

    chosen.push(best);
    remaining = {
      calories: remaining.calories - (best.calories || 0),
      protein: remaining.protein - (best.protein || 0),
      carbs: remaining.carbs - (best.carbs || 0),
      fat: remaining.fat - (best.fat || 0),
    };
    remainingBudget -= mealCost(best);
  }

  const totalCost = budget - remainingBudget;
  return { chosen, remaining, totalCost };
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------
export default function App() {
  const [tab, setTab] = useState("today");
  const [ready, setReady] = useState(false);

  const [meals, setMeals] = useState([]);
  const [log, setLog] = useState({}); // date -> { plan:[mealId], entries:{slotKey:{...}} }
  const [location, setLocation] = useState("");
  const [activeProgramKey, setActiveProgramKey] = useState("cutler");
  const [workoutLogs, setWorkoutLogs] = useState({}); // date -> { dayIndex, sets: [{exercise, weight, reps, rir, notes, suggestedNext}] }
  const [goals, setGoals] = useState({ calories: "", protein: "", carbs: "", fat: "", budget: "" });
  const [mealTimes, setMealTimes] = useState({}); // mealId -> "HH:MM"
  const [notifiedToday, setNotifiedToday] = useState({}); // `${date}_${mealId}` -> true, in-memory only
  const [programStartDates, setProgramStartDates] = useState({}); // programKey -> "YYYY-MM-DD"
  const [trainingMaxes, setTrainingMaxes] = useState({}); // liftName -> number (used by Bullmastiff)

  useEffect(() => {
    (async () => {
      setMeals(await load("meals", []));
      setLog(await load("dailyLog", {}));
      setLocation(await load("location", ""));
      setActiveProgramKey(await load("activeProgram", "cutler"));
      setWorkoutLogs(await load("workoutLogs", {}));
      setGoals(await load("goals", { calories: "", protein: "", carbs: "", fat: "", budget: "" }));
      setMealTimes(await load("mealTimes", {}));
      setProgramStartDates(await load("programStartDates", {}));
      setTrainingMaxes(await load("trainingMaxes", {}));
      setReady(true);
    })();
  }, []);
  useEffect(() => { if (ready) save("meals", meals); }, [meals, ready]);
  useEffect(() => { if (ready) save("dailyLog", log); }, [log, ready]);
  useEffect(() => { if (ready) save("location", location); }, [location, ready]);
  useEffect(() => { if (ready) save("activeProgram", activeProgramKey); }, [activeProgramKey, ready]);
  useEffect(() => { if (ready) save("workoutLogs", workoutLogs); }, [workoutLogs, ready]);
  useEffect(() => { if (ready) save("goals", goals); }, [goals, ready]);
  useEffect(() => { if (ready) save("mealTimes", mealTimes); }, [mealTimes, ready]);
  useEffect(() => { if (ready) save("programStartDates", programStartDates); }, [programStartDates, ready]);
  useEffect(() => { if (ready) save("trainingMaxes", trainingMaxes); }, [trainingMaxes, ready]);

  // Poll the clock once a minute while the app is open; fire a notification
  // (or fall back to an in-app banner) for any planned, not-yet-eaten meal
  // whose scheduled time has arrived. Only works while this tab is active —
  // no service worker / push here.
  const [banner, setBanner] = useState(null);
  useEffect(() => {
    if (!ready) return;
    const check = () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      const date = todayStr();
      const dayLog = log[date] || { plan: [], entries: {} };
      dayLog.plan.forEach((mealId) => {
        const time = mealTimes[mealId];
        if (!time || time !== hhmm) return;
        const entry = dayLog.entries[mealId];
        if (entry?.status === "done" || entry?.status === "replaced") return;
        const key = `${date}_${mealId}`;
        if (notifiedToday[key]) return;
        const meal = meals.find((m) => m.id === mealId);
        const title = "FORGE — meal time";
        const body = meal ? `Time to eat: ${meal.name}` : "Time for your next planned meal";
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification(title, { body });
        } else {
          setBanner(body);
          setTimeout(() => setBanner(null), 15000);
        }
        setNotifiedToday((prev) => ({ ...prev, [key]: true }));
      });
    };
    const id = setInterval(check, 30000);
    check();
    return () => clearInterval(id);
  }, [ready, log, mealTimes, notifiedToday, meals]);

  if (!ready) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center text-zinc-400">
        <Loader2 className="animate-spin mr-2" size={20} /> Loading FORGE…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans pb-24">
      <Header />
      {banner && (
        <div className="max-w-2xl mx-auto px-4 pt-3">
          <div className="bg-orange-600 text-zinc-950 rounded-xl px-3.5 py-2.5 text-sm font-medium flex items-center gap-2">
            <Bell size={15} /> {banner}
          </div>
        </div>
      )}
      <main className="max-w-2xl mx-auto px-4 pt-4">
        {tab === "today" && (
          <TodayTab
            meals={meals}
            log={log}
            setLog={setLog}
            activeProgramKey={activeProgramKey}
            setActiveProgramKey={setActiveProgramKey}
          />
        )}
        {tab === "prep" && (
          <PrepTab
            meals={meals}
            setMeals={setMeals}
            location={location}
            setLocation={setLocation}
            goals={goals}
            setGoals={setGoals}
            log={log}
            setLog={setLog}
          />
        )}
        {tab === "cookbook" && (
          <CookbookTab goals={goals} setMeals={setMeals} setLog={setLog} meals={meals} log={log} activeProgramKey={activeProgramKey} programStartDates={programStartDates} />
        )}
        {tab === "reminders" && (
          <RemindersTab meals={meals} mealTimes={mealTimes} setMealTimes={setMealTimes} log={log} />
        )}
        {tab === "train" && (
          <TrainTab
            activeProgramKey={activeProgramKey}
            setActiveProgramKey={setActiveProgramKey}
            workoutLogs={workoutLogs}
            setWorkoutLogs={setWorkoutLogs}
            programStartDates={programStartDates}
            setProgramStartDates={setProgramStartDates}
            trainingMaxes={trainingMaxes}
            setTrainingMaxes={setTrainingMaxes}
          />
        )}
      </main>
      <NavBar tab={tab} setTab={setTab} />
    </div>
  );
}

function Header() {
  return (
    <header className="border-b border-zinc-800 bg-zinc-950/95 backdrop-blur sticky top-0 z-10">
      <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-2">
        <div className="w-8 h-8 rounded bg-orange-600 flex items-center justify-center font-black text-zinc-950 text-sm">F</div>
        <div>
          <div className="font-black tracking-tight text-lg leading-none">FORGE</div>
          <div className="text-[11px] text-zinc-500 leading-none mt-0.5">nutrition · training log</div>
        </div>
      </div>
    </header>
  );
}

function NavBar({ tab, setTab }) {
  const items = [
    { key: "today", label: "Today", icon: ClipboardList },
    { key: "prep", label: "Prep", icon: UtensilsCrossed },
    { key: "cookbook", label: "Cookbook", icon: BookOpen },
    { key: "train", label: "Train", icon: Dumbbell },
    { key: "reminders", label: "Remind", icon: Bell },
  ];
  return (
    <nav className="fixed bottom-0 inset-x-0 bg-zinc-900 border-t border-zinc-800 z-10">
      <div className="max-w-2xl mx-auto grid grid-cols-5">
        {items.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`flex flex-col items-center gap-1 py-3 text-xs font-medium transition-colors ${
              tab === key ? "text-orange-500" : "text-zinc-500"
            }`}
          >
            <Icon size={20} />
            {label}
          </button>
        ))}
      </div>
    </nav>
  );
}

// ---------------------------------------------------------------------------
// TODAY TAB — daily meal checklist with cheat-meal override
// ---------------------------------------------------------------------------
function TodayTab({ meals, log, setLog, activeProgramKey, setActiveProgramKey }) {
  const date = todayStr();
  const dayLog = log[date] || { plan: [], entries: {} };
  const program = PROGRAMS[activeProgramKey];

  const addToPlan = (mealId) => {
    setLog((prev) => {
      const d = prev[date] || { plan: [], entries: {} };
      if (d.plan.includes(mealId)) return prev;
      return { ...prev, [date]: { ...d, plan: [...d.plan, mealId] } };
    });
  };
  const removeFromPlan = (mealId) => {
    setLog((prev) => {
      const d = prev[date] || { plan: [], entries: {} };
      const entries = { ...d.entries };
      delete entries[mealId];
      return { ...prev, [date]: { ...d, plan: d.plan.filter((id) => id !== mealId), entries } };
    });
  };
  const markDone = (mealId) => {
    setLog((prev) => {
      const d = prev[date] || { plan: [], entries: {} };
      return { ...prev, [date]: { ...d, entries: { ...d.entries, [mealId]: { status: "done" } } } };
    });
  };
  const unmark = (mealId) => {
    setLog((prev) => {
      const d = prev[date] || { plan: [], entries: {} };
      const entries = { ...d.entries };
      delete entries[mealId];
      return { ...prev, [date]: { ...d, entries } };
    });
  };
  const override = (mealId, food, cals) => {
    setLog((prev) => {
      const d = prev[date] || { plan: [], entries: {} };
      return {
        ...prev,
        [date]: { ...d, entries: { ...d.entries, [mealId]: { status: "replaced", food, calories: cals } } },
      };
    });
  };

  const plannedMeals = dayLog.plan.map((id) => meals.find((m) => m.id === id)).filter(Boolean);

  const totals = useMemo(() => {
    let cals = 0, planned = 0;
    plannedMeals.forEach((m) => {
      const e = dayLog.entries[m.id];
      planned += m.calories || 0;
      if (e?.status === "done") cals += m.calories || 0;
      else if (e?.status === "replaced") cals += e.calories || 0;
    });
    return { cals, planned };
  }, [plannedMeals, dayLog]);

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold text-zinc-400 uppercase tracking-wide">
          {new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}
        </h2>
        <div className="text-right">
          <div className="text-2xl font-black text-orange-500 leading-none">{totals.cals}</div>
          <div className="text-[11px] text-zinc-500">of {totals.planned} kcal logged</div>
        </div>
      </div>

      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3">
        <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wide flex items-center gap-1.5">
          <Dumbbell size={13} /> Training program
        </label>
        <select
          value={activeProgramKey}
          onChange={(e) => setActiveProgramKey(e.target.value)}
          className="w-full mt-1.5 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm"
        >
          {Object.entries(PROGRAMS).map(([key, p]) => (
            <option key={key} value={key}>{p.label}</option>
          ))}
        </select>
        <p className="text-xs text-zinc-500 mt-1.5">{program.style}</p>
        <p className="text-[11px] text-zinc-600 mt-2">Full set logging is in the Train tab — this stays in sync with whatever you pick here.</p>
      </div>

      {plannedMeals.length === 0 && (
        <EmptyState
          icon={ClipboardList}
          title="Nothing on today's plan"
          body="Add meals from your Prep library below to build today's checklist."
        />
      )}

      <div className="space-y-2">
        {plannedMeals.map((m) => (
          <MealRow
            key={m.id}
            meal={m}
            entry={dayLog.entries[m.id]}
            onDone={() => markDone(m.id)}
            onUnmark={() => unmark(m.id)}
            onOverride={(food, cals) => override(m.id, food, cals)}
            onRemove={() => removeFromPlan(m.id)}
          />
        ))}
      </div>

      <div className="pt-2">
        <h3 className="text-xs font-semibold text-zinc-500 uppercase tracking-wide mb-2">Add from your prep library</h3>
        {meals.length === 0 ? (
          <p className="text-sm text-zinc-500">No meals saved yet — build some in the Prep tab first.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {meals
              .filter((m) => !dayLog.plan.includes(m.id))
              .map((m) => (
                <button
                  key={m.id}
                  onClick={() => addToPlan(m.id)}
                  className="flex items-center gap-1.5 bg-zinc-900 border border-zinc-800 rounded-full pl-3 pr-2 py-1.5 text-sm text-zinc-300 hover:border-orange-600/60"
                >
                  {m.name} <span className="text-zinc-500 text-xs">{m.calories}kcal</span>
                  <Plus size={14} className="text-orange-500" />
                </button>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}

function MealRow({ meal, entry, onDone, onUnmark, onOverride, onRemove }) {
  const [showOverride, setShowOverride] = useState(false);
  const [food, setFood] = useState("");
  const [cals, setCals] = useState("");

  const status = entry?.status;

  return (
    <div className={`rounded-xl border p-3 ${status === "done" ? "border-teal-700/60 bg-teal-950/20" : status === "replaced" ? "border-orange-700/60 bg-orange-950/10" : "border-zinc-800 bg-zinc-900"}`}>
      <div className="flex items-center gap-3">
        <button
          onClick={() => (status === "done" ? onUnmark() : onDone())}
          className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center border-2 transition-colors ${
            status === "done" ? "bg-teal-600 border-teal-600" : "border-zinc-600"
          }`}
        >
          {status === "done" && <Check size={16} className="text-zinc-950" />}
        </button>
        <div className="flex-1 min-w-0">
          <div className="font-medium text-sm truncate">{meal.name}</div>
          {status === "replaced" ? (
            <div className="text-xs text-orange-400">Replaced: {entry.food} · {entry.calories} kcal</div>
          ) : (
            <div className="text-xs text-zinc-500">{meal.calories} kcal{meal.protein ? ` · ${meal.protein}g protein` : ""}</div>
          )}
        </div>
        <button onClick={() => setShowOverride((s) => !s)} className="text-xs text-zinc-500 px-2 py-1 hover:text-orange-500">
          {status === "replaced" ? "Edit" : "Swap"}
        </button>
        <button onClick={onRemove} className="text-zinc-600 hover:text-red-500">
          <Trash2 size={15} />
        </button>
      </div>
      {showOverride && (
        <div className="mt-3 pt-3 border-t border-zinc-800 flex gap-2">
          <input
            className="flex-1 bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1.5 text-sm"
            placeholder="What did you actually eat?"
            value={food}
            onChange={(e) => setFood(e.target.value)}
          />
          <input
            type="number"
            className="w-24 bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1.5 text-sm"
            placeholder="kcal"
            value={cals}
            onChange={(e) => setCals(e.target.value)}
          />
          <button
            onClick={() => {
              if (!food || !cals) return;
              onOverride(food, Number(cals));
              setShowOverride(false);
              setFood(""); setCals("");
            }}
            className="bg-orange-600 text-zinc-950 font-semibold rounded-lg px-3 text-sm"
          >
            Save
          </button>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// PREP TAB — meal + ingredient library with cost estimation
// ---------------------------------------------------------------------------
function PrepTab({ meals, setMeals, location, setLocation, goals, setGoals, log, setLog }) {
  const [showForm, setShowForm] = useState(false);

  const addMeal = (meal) => setMeals((prev) => [...prev, { ...meal, id: uid() }]);
  const deleteMeal = (id) => setMeals((prev) => prev.filter((m) => m.id !== id));

  const addMealToToday = (mealId) => {
    const date = todayStr();
    setLog((prev) => {
      const d = prev[date] || { plan: [], entries: {} };
      if (d.plan.includes(mealId)) return prev;
      return { ...prev, [date]: { ...d, plan: [...d.plan, mealId] } };
    });
  };

  return (
    <div className="space-y-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 flex items-center gap-2">
        <DollarSign size={16} className="text-zinc-500 shrink-0" />
        <input
          className="flex-1 bg-transparent text-sm outline-none placeholder:text-zinc-600"
          placeholder="Your area (e.g. Parkersburg, WV) — for cost context"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
        />
      </div>
      <p className="text-[11px] text-zinc-600 flex gap-1.5">
        <Info size={13} className="shrink-0 mt-0.5" />
        Grocery costs below are estimates from typical US grocery pricing, not a live lookup of your local stores — tap any price to override it with what you actually pay.
      </p>

      <GoalsPanel meals={meals} goals={goals} setGoals={setGoals} onAddToToday={addMealToToday} log={log} />

      <button
        onClick={() => setShowForm((s) => !s)}
        className="w-full flex items-center justify-center gap-2 bg-orange-600 text-zinc-950 font-semibold rounded-xl py-2.5 text-sm"
      >
        <Plus size={16} /> {showForm ? "Close" : "New meal prep item"}
      </button>

      {showForm && <MealForm onSave={(m) => { addMeal(m); setShowForm(false); }} />}

      <div className="space-y-3">
        {meals.length === 0 && (
          <EmptyState icon={UtensilsCrossed} title="No meals yet" body="Add your prep meals with ingredients to auto-estimate grocery cost." />
        )}
        {meals.map((m) => (
          <MealCard key={m.id} meal={m} onDelete={() => deleteMeal(m.id)} />
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// GOALS + MEAL-COMBO SUGGESTIONS
// ---------------------------------------------------------------------------
function GoalsPanel({ meals, goals, setGoals, onAddToToday, log }) {
  const [showTdee, setShowTdee] = useState(false);
  const [bio, setBio] = useState({ sex: "male", weightLb: "", heightIn: "", age: "", activity: "moderate", adjust: "0" });
  const [result, setResult] = useState(null);
  const [addedIds, setAddedIds] = useState([]);

  const setGoal = (field, val) => setGoals((prev) => ({ ...prev, [field]: val }));

  const runTdee = () => {
    const { weightLb, heightIn, age, sex, activity, adjust } = bio;
    if (!weightLb || !heightIn || !age) return;
    const tdee = calcTDEE({ sex, weightLb: Number(weightLb), heightIn: Number(heightIn), age: Number(age), activity });
    const calories = tdee + Number(adjust || 0);
    setGoal("calories", String(calories));
    // simple default split if protein/carbs/fat are still blank: 1g protein/lb bodyweight, 25% cals from fat, rest carbs
    setGoals((prev) => {
      const protein = prev.protein || String(Math.round(Number(weightLb)));
      const fat = prev.fat || String(Math.round((calories * 0.25) / 9));
      const proteinCals = Number(protein) * 4;
      const fatCals = Number(fat) * 9;
      const carbs = prev.carbs || String(Math.max(0, Math.round((calories - proteinCals - fatCals) / 4)));
      return { ...prev, calories: String(calories), protein, fat, carbs };
    });
  };

  const target = {
    calories: Number(goals.calories) || 0,
    protein: Number(goals.protein) || 0,
    carbs: Number(goals.carbs) || 0,
    fat: Number(goals.fat) || 0,
  };
  const budget = Number(goals.budget) || 0;
  const hasTargets = target.calories > 0;

  const generate = (jitter = 0) => {
    const r = suggestCombo({ meals, target, budget: budget ? budget / 7 : Infinity, jitter });
    setResult(r);
    setAddedIds([]);
  };

  const totals = useMemo(() => {
    if (!result) return null;
    return result.chosen.reduce(
      (acc, m) => ({
        calories: acc.calories + (m.calories || 0),
        protein: acc.protein + (m.protein || 0),
        carbs: acc.carbs + (m.carbs || 0),
        fat: acc.fat + (m.fat || 0),
        cost: acc.cost + mealCost(m),
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0, cost: 0 }
    );
  }, [result]);

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3.5 space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-xs font-semibold text-zinc-500 uppercase tracking-wide">Daily goals</div>
        <button onClick={() => setShowTdee((s) => !s)} className="text-xs text-orange-500 font-medium">
          {showTdee ? "Hide TDEE calculator" : "Calculate from TDEE"}
        </button>
      </div>

      {showTdee && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-3 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <select className="bg-zinc-900 border border-zinc-800 rounded px-2 py-1.5 text-sm" value={bio.sex} onChange={(e) => setBio((b) => ({ ...b, sex: e.target.value }))}>
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
            <select className="bg-zinc-900 border border-zinc-800 rounded px-2 py-1.5 text-sm" value={bio.activity} onChange={(e) => setBio((b) => ({ ...b, activity: e.target.value }))}>
              <option value="sedentary">Sedentary</option>
              <option value="light">Light activity</option>
              <option value="moderate">Moderate (training 3-5x/wk)</option>
              <option value="active">Very active</option>
              <option value="athlete">Athlete / physical job</option>
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input type="number" placeholder="Weight (lb)" className="bg-zinc-900 border border-zinc-800 rounded px-2 py-1.5 text-sm" value={bio.weightLb} onChange={(e) => setBio((b) => ({ ...b, weightLb: e.target.value }))} />
            <input type="number" placeholder="Height (in)" className="bg-zinc-900 border border-zinc-800 rounded px-2 py-1.5 text-sm" value={bio.heightIn} onChange={(e) => setBio((b) => ({ ...b, heightIn: e.target.value }))} />
            <input type="number" placeholder="Age" className="bg-zinc-900 border border-zinc-800 rounded px-2 py-1.5 text-sm" value={bio.age} onChange={(e) => setBio((b) => ({ ...b, age: e.target.value }))} />
          </div>
          <div className="flex items-center gap-2">
            <input type="number" placeholder="+/- kcal (e.g. 300 for surplus)" className="flex-1 bg-zinc-900 border border-zinc-800 rounded px-2 py-1.5 text-sm" value={bio.adjust} onChange={(e) => setBio((b) => ({ ...b, adjust: e.target.value }))} />
            <button onClick={runTdee} className="bg-orange-600 text-zinc-950 font-semibold rounded px-3 py-1.5 text-sm">Fill goals</button>
          </div>
          <p className="text-[11px] text-zinc-600">Mifflin-St Jeor estimate. Protein/carb/fat split defaults to 1g/lb protein and 25% of calories from fat — edit the fields below to match your actual coach's numbers.</p>
        </div>
      )}

      <div className="grid grid-cols-4 gap-2">
        <div>
          <label className="text-[10px] text-zinc-600">Calories</label>
          <input type="number" className="w-full bg-zinc-950 border border-zinc-800 rounded px-2 py-1.5 text-sm" value={goals.calories} onChange={(e) => setGoal("calories", e.target.value)} />
        </div>
        <div>
          <label className="text-[10px] text-zinc-600">Protein g</label>
          <input type="number" className="w-full bg-zinc-950 border border-zinc-800 rounded px-2 py-1.5 text-sm" value={goals.protein} onChange={(e) => setGoal("protein", e.target.value)} />
        </div>
        <div>
          <label className="text-[10px] text-zinc-600">Carb g</label>
          <input type="number" className="w-full bg-zinc-950 border border-zinc-800 rounded px-2 py-1.5 text-sm" value={goals.carbs} onChange={(e) => setGoal("carbs", e.target.value)} />
        </div>
        <div>
          <label className="text-[10px] text-zinc-600">Fat g</label>
          <input type="number" className="w-full bg-zinc-950 border border-zinc-800 rounded px-2 py-1.5 text-sm" value={goals.fat} onChange={(e) => setGoal("fat", e.target.value)} />
        </div>
      </div>
      <div>
        <label className="text-[10px] text-zinc-600">Weekly grocery budget (optional — leave blank for no cap)</label>
        <input type="number" placeholder="e.g. 150" className="w-full bg-zinc-950 border border-zinc-800 rounded px-2 py-1.5 text-sm" value={goals.budget} onChange={(e) => setGoal("budget", e.target.value)} />
      </div>

      <button
        onClick={() => generate(0)}
        disabled={!hasTargets || meals.length === 0}
        className="w-full bg-orange-600 disabled:bg-zinc-800 disabled:text-zinc-600 text-zinc-950 font-semibold rounded-lg py-2 text-sm"
      >
        Suggest a meal combo
      </button>
      {meals.length === 0 && <p className="text-[11px] text-zinc-600 text-center">Add at least one meal below first.</p>}

      {result && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-3 space-y-2">
          {result.chosen.length === 0 ? (
            <p className="text-sm text-zinc-500">No combo fits within that budget/target with your current meals — try adding cheaper or lower-calorie meals, or raising the budget.</p>
          ) : (
            <>
              <div className="space-y-1.5">
                {result.chosen.map((m, i) => (
                  <div key={i} className="flex items-center justify-between text-sm">
                    <span className="text-zinc-200">{m.name}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-zinc-500">{m.calories}kcal · ${mealCost(m).toFixed(2)}</span>
                      <button
                        onClick={() => { onAddToToday(m.id); setAddedIds((prev) => [...prev, `${i}`]); }}
                        className={`text-xs rounded-full px-2 py-1 font-medium ${addedIds.includes(`${i}`) ? "bg-teal-700 text-zinc-100" : "bg-zinc-800 text-orange-500"}`}
                      >
                        {addedIds.includes(`${i}`) ? <Check size={12} /> : "Add"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="border-t border-zinc-800 pt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                <span className="text-zinc-500">Calories</span><span className="text-right">{totals.calories} / {target.calories}</span>
                <span className="text-zinc-500">Protein</span><span className="text-right">{totals.protein}g / {target.protein}g</span>
                <span className="text-zinc-500">Carbs</span><span className="text-right">{totals.carbs}g / {target.carbs}g</span>
                <span className="text-zinc-500">Fat</span><span className="text-right">{totals.fat}g / {target.fat}g</span>
                <span className="text-zinc-500">Cost (this combo)</span>
                <span className={`text-right font-semibold ${budget && totals.cost > budget / 7 ? "text-red-500" : "text-teal-500"}`}>
                  ${totals.cost.toFixed(2)}{budget ? ` / $${(budget / 7).toFixed(2)} daily share` : ""}
                </span>
              </div>
              <button onClick={() => generate(0.4)} className="w-full flex items-center justify-center gap-1.5 text-xs text-zinc-400 border border-zinc-800 rounded-lg py-1.5">
                <RotateCcw size={12} /> Try a different combo
              </button>
              <p className="text-[10px] text-zinc-600 flex gap-1"><Info size={11} className="shrink-0 mt-0.5" /> Heuristic best-fit from your saved meals, not a guaranteed exact match — nudge quantities or add more meal variety for a tighter fit.</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// AI TAB — generates a fresh meal plan from macros/budget via the Claude API,
// no saved meal library required. Ingredient costs are still run through the
// local price table (not the model's own guess) so estimates stay consistent
// with the rest of the app.
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// COOKBOOK — a recipe set covering breakfast/lunch/dinner/snack, built
// entirely from ingredients recognized by the local price table above.
// Macros are standard approximations for these common bodybuilding-style
// meals, not lab-tested values. `ingredients` quantities are PER SERVING,
// denominated in whatever unit estimatePrice() returns for that ingredient
// name (lb, dozen, 32oz tub, etc.) so cost math lines up directly with the
// rest of the app and scales correctly regardless of how many days a given
// recipe is used across the week.
// ---------------------------------------------------------------------------
const COOKBOOK = {
  breakfast: [
    { id: "b1", name: "Egg & Oat Bowl", perServing: { calories: 610, protein: 29, carbs: 83, fat: 20 },
      ingredients: [{ name: "eggs", qty: 0.25 }, { name: "oats", qty: 0.2 }, { name: "banana", qty: 0.357 }],
      instructions: [
        "Scramble eggs (3 per serving) in a nonstick pan over medium heat, ~4 min.",
        "Cook oats per package instructions (stovetop or microwave) — about 1 cup dry per serving.",
        "Slice banana over the oats once plated.",
        "For batch prep: scramble all eggs for the week at once, cool, and portion into containers with a base of dry oats to cook fresh each morning (oats reheat poorly, so prep dry oats + pre-cooked eggs separately).",
      ] },
    { id: "b2", name: "Greek Yogurt Protein Bowl", perServing: { calories: 450, protein: 35, carbs: 55, fat: 8 },
      ingredients: [{ name: "greek yogurt", qty: 0.357 }, { name: "oats", qty: 0.0714 }, { name: "berries", qty: 0.25 }],
      instructions: [
        "No cooking needed — this is a no-prep bowl.",
        "Portion 1.5 cups Greek yogurt into a container per serving.",
        "Top with a small handful of dry oats (or granola) and a handful of berries just before eating.",
        "For batch prep: portion yogurt into containers for the week and store berries/oats separately so they don't go soggy — combine fresh each morning.",
      ] },
    { id: "b3", name: "Protein Oat Pancakes", perServing: { calories: 520, protein: 40, carbs: 55, fat: 12 },
      ingredients: [{ name: "oats", qty: 0.2 }, { name: "eggs", qty: 0.167 }, { name: "whey protein powder", qty: 0.0171 }],
      instructions: [
        "Blend 1 cup oats, 2 eggs, and 1 scoop whey per serving into a smooth batter.",
        "Cook like regular pancakes on a lightly oiled nonstick pan, 2-3 min per side.",
        "For batch prep: multiply the batter by the number of servings needed, cook all pancakes at once, cool completely, then stack with parchment paper between and refrigerate or freeze. Reheat in a toaster or pan.",
      ] },
    { id: "b4", name: "Cottage Cheese Toast", perServing: { calories: 430, protein: 32, carbs: 35, fat: 16 },
      ingredients: [{ name: "cottage cheese", qty: 0.5 }, { name: "bread", qty: 0.1 }, { name: "peanut butter", qty: 0.0314 }],
      instructions: [
        "Toast 2 slices of bread per serving.",
        "Spread 1 tbsp peanut butter on the toast.",
        "Top with 1 cup cottage cheese on the side or spooned on top.",
        "No real batch-cooking needed — just portion cottage cheese into containers and toast bread fresh each morning.",
      ] },
    { id: "b5", name: "Honey Oat Protein Bowl", perServing: { calories: 580, protein: 34, carbs: 95, fat: 6 },
      ingredients: [{ name: "oats", qty: 0.2 }, { name: "whey protein powder", qty: 0.0171 }, { name: "honey", qty: 0.05 }, { name: "banana", qty: 0.357 }],
      instructions: [
        "Cook 1 cup dry oats per serving per package instructions.",
        "Stir in 1 scoop whey once oats have cooled slightly (adding it hot can clump the protein).",
        "Drizzle with 1 tbsp honey and top with sliced banana.",
        "For batch prep: cook a large batch of plain oats, portion into containers, and stir in whey/honey/banana fresh each morning.",
      ] },
    { id: "b6", name: "Egg White Veggie Scramble", perServing: { calories: 320, protein: 34, carbs: 18, fat: 10 },
      ingredients: [{ name: "egg whites", qty: 0.3 }, { name: "spinach", qty: 0.15 }, { name: "cheddar cheese", qty: 0.1 }, { name: "bread", qty: 0.1 }],
      instructions: [
        "Sauté a handful of spinach in a nonstick pan for 1 min until wilted.",
        "Pour in liquid egg whites (about 1 cup per serving) and scramble until just set.",
        "Sprinkle shredded cheddar on top and fold in.",
        "Serve with 2 slices of toast. For batch prep, this reheats fine — cook all servings' worth at once and portion into containers.",
      ] },
    { id: "b7", name: "Levrone Egg White Oat Bowl", inspiredBy: "Kevin Levrone's actual Meal 1 (10 egg whites, 2 whole eggs, oatmeal)", perServing: { calories: 460, protein: 53, carbs: 27, fat: 13 },
      ingredients: [{ name: "egg whites", qty: 0.625 }, { name: "eggs", qty: 0.167 }, { name: "oats", qty: 0.1 }],
      instructions: [
        "Scramble 10oz liquid egg whites with 2 whole eggs in a nonstick pan over medium heat until just set.",
        "Cook 1/2 cup dry oats per package instructions on the side.",
        "This is close to Levrone's actual documented breakfast during his competitive years — very high protein, moderate carb, low fat.",
        "For batch prep: scramble all the eggs for the week at once and portion, but cook oats fresh each morning since they reheat poorly.",
      ] },
  ],
  lunch: [
    { id: "l1", name: "Chicken Rice Bowl", inspiredBy: "Ronnie Coleman & Kai Greene's chicken-and-rice staple", perServing: { calories: 520, protein: 45, carbs: 50, fat: 12 },
      ingredients: [{ name: "chicken breast", qty: 0.375 }, { name: "rice", qty: 0.143 }, { name: "broccoli", qty: 0.357 }, { name: "olive oil", qty: 0.0214 }],
      instructions: [
        "Season chicken breast (6oz per serving) with salt, pepper, and paprika; bake at 400°F for 20-25 min or pan-sear ~6 min per side until cooked through.",
        "Cook rice per package instructions (rice cooker is easiest for batch amounts).",
        "Steam or roast broccoli (7-10 min) tossed in a little olive oil.",
        "For batch prep: cook all chicken breasts at once on a sheet pan, cook one large pot of rice, roast all broccoli on a second sheet pan, then portion evenly into containers.",
      ] },
    { id: "l2", name: "Ground Beef & Potato", perServing: { calories: 560, protein: 40, carbs: 45, fat: 20 },
      ingredients: [{ name: "ground beef", qty: 0.375 }, { name: "potato", qty: 0.5 }, { name: "spinach", qty: 0.286 }],
      instructions: [
        "Brown ground beef (6oz per serving) in a skillet over medium-high heat, breaking it up as it cooks, ~8 min. Season with salt, pepper, garlic powder.",
        "Dice and roast or boil potatoes (8oz per serving) until fork-tender, ~20-25 min roasted at 425°F.",
        "Wilt spinach in the same pan as the beef in the last minute of cooking.",
        "For batch prep: brown all the beef in one large batch, roast all potatoes on sheet pans, then portion into containers with spinach on top.",
      ] },
    { id: "l3", name: "Tilapia & Sweet Potato", perServing: { calories: 430, protein: 42, carbs: 35, fat: 10 },
      ingredients: [{ name: "tilapia", qty: 0.375 }, { name: "sweet potato", qty: 0.375 }, { name: "avocado", qty: 0.25 }],
      instructions: [
        "Season tilapia (6oz per serving) with lemon, salt, and pepper; bake at 400°F for 12-15 min until it flakes easily.",
        "Cube and roast sweet potato (6oz per serving) at 425°F for 20-25 min.",
        "Add a quarter avocado, sliced, right before eating (avocado doesn't hold up to batch prep — slice fresh).",
        "For batch prep: bake all tilapia and all sweet potato on sheet pans at the same time, portion into containers, and add fresh avocado each day.",
      ] },
    { id: "l4", name: "Salmon Power Bowl", inspiredBy: "Kevin Levrone's fish-and-rice repeat meals", perServing: { calories: 540, protein: 38, carbs: 45, fat: 20 },
      ingredients: [{ name: "salmon", qty: 0.313 }, { name: "rice", qty: 0.143 }, { name: "mixed vegetables", qty: 0.571 }],
      instructions: [
        "Season salmon (5oz per serving) with salt, pepper, and a squeeze of lemon; bake at 400°F for 12-15 min.",
        "Cook rice per package instructions.",
        "Steam mixed vegetables 5-7 min or roast alongside the salmon.",
        "For batch prep: bake all the salmon on one sheet pan, cook a large batch of rice, steam all the vegetables, then portion into containers.",
      ] },
    { id: "l5", name: "Steak Fajita Bowl", perServing: { calories: 560, protein: 40, carbs: 45, fat: 20 },
      ingredients: [{ name: "sirloin steak", qty: 0.375 }, { name: "rice", qty: 0.143 }, { name: "mixed vegetables", qty: 0.571 }, { name: "avocado", qty: 0.25 }],
      instructions: [
        "Slice sirloin steak (6oz per serving) thin and sear in a hot pan 2-3 min per side for medium; season with cumin, chili powder, salt.",
        "Sauté mixed vegetables (bell pepper/onion style mix works well) in the same pan after removing the steak.",
        "Cook rice per package instructions.",
        "For batch prep: sear all the steak in batches so the pan stays hot, sauté all vegetables together, cook one large pot of rice, portion into containers, and slice avocado fresh each day.",
      ] },
    { id: "l6", name: "Chicken Thigh Sweet Potato Bowl", perServing: { calories: 520, protein: 38, carbs: 40, fat: 18 },
      ingredients: [{ name: "chicken thigh", qty: 0.375 }, { name: "sweet potato", qty: 0.375 }, { name: "spinach", qty: 0.15 }],
      instructions: [
        "Season boneless chicken thighs (6oz per serving) with salt, pepper, garlic; bake at 400°F for 25-30 min or pan-sear until internal temp hits 165°F.",
        "Cube and roast sweet potato at 425°F for 20-25 min.",
        "Wilt spinach in a hot pan for 1 min, or add raw to the container to wilt when reheated.",
        "For batch prep: bake all chicken thighs and all sweet potato together on sheet pans, then portion into containers with spinach.",
      ] },
    { id: "l7", name: "Wheeler Chicken & Salad", inspiredBy: "Flex Wheeler's contest-prep chicken-and-green-salad meals", perServing: { calories: 430, protein: 55, carbs: 8, fat: 18 },
      ingredients: [{ name: "chicken breast", qty: 0.5 }, { name: "spinach", qty: 0.2 }, { name: "olive oil", qty: 0.03 }],
      instructions: [
        "Season and grill or pan-sear chicken breast (8oz per serving) until cooked through, ~7-8 min per side.",
        "Serve over a bed of spinach or mixed greens, dressed lightly with olive oil, salt, pepper, and a squeeze of lemon.",
        "This mirrors Wheeler's low-carb, high-protein contest-prep meals almost exactly — good option when carbs need to come down for a cut.",
        "For batch prep: grill all the chicken at once and slice, keep the greens separate and add fresh each day so they don't wilt.",
      ] },
  ],
  dinner: [
    { id: "d1", name: "Steak & Potato", inspiredBy: "Ronnie Coleman & Kevin Levrone's steak meals", perServing: { calories: 600, protein: 42, carbs: 50, fat: 22 },
      ingredients: [{ name: "sirloin steak", qty: 0.375 }, { name: "potato", qty: 0.5 }, { name: "broccoli", qty: 0.357 }],
      instructions: [
        "Season sirloin steak (6oz per serving) generously with salt and pepper; sear in a hot cast-iron pan 3-4 min per side for medium.",
        "Roast diced potatoes at 425°F for 20-25 min, tossed in a little oil and salt.",
        "Steam or roast broccoli 7-10 min.",
        "For batch prep: sear all steaks (working in batches so the pan stays hot), roast all potatoes and broccoli on sheet pans, then portion into containers.",
      ] },
    { id: "d2", name: "Chicken Pasta", perServing: { calories: 560, protein: 45, carbs: 55, fat: 14 },
      ingredients: [{ name: "chicken breast", qty: 0.375 }, { name: "pasta", qty: 0.125 }, { name: "spinach", qty: 0.286 }, { name: "olive oil", qty: 0.0214 }],
      instructions: [
        "Boil pasta (2oz dry per serving) per package instructions.",
        "Season and pan-sear diced chicken breast (6oz per serving) until cooked through, ~8 min.",
        "Toss pasta with a little olive oil, the cooked chicken, and wilted spinach.",
        "For batch prep: boil all the pasta at once, cook all the chicken in one large batch, wilt all the spinach in the pasta water residual heat, then toss everything together and portion into containers.",
      ] },
    { id: "d3", name: "Ground Beef Stir Fry", perServing: { calories: 580, protein: 40, carbs: 50, fat: 22 },
      ingredients: [{ name: "ground beef", qty: 0.375 }, { name: "mixed vegetables", qty: 0.571 }, { name: "rice", qty: 0.143 }],
      instructions: [
        "Brown ground beef (6oz per serving) in a wok or large skillet over high heat, ~7-8 min. Season with soy sauce, garlic, ginger to taste.",
        "Add mixed vegetables to the same pan and stir-fry 4-5 min until tender-crisp.",
        "Cook rice per package instructions.",
        "For batch prep: brown all the beef in batches, stir-fry all the vegetables together, cook one large pot of rice, then portion into containers.",
      ] },
    { id: "d4", name: "Baked Tilapia & Rice", perServing: { calories: 430, protein: 42, carbs: 45, fat: 6 },
      ingredients: [{ name: "tilapia", qty: 0.375 }, { name: "rice", qty: 0.143 }, { name: "broccoli", qty: 0.357 }],
      instructions: [
        "Season tilapia (6oz per serving) with lemon, salt, pepper; bake at 400°F for 12-15 min.",
        "Cook rice per package instructions.",
        "Steam or roast broccoli 7-10 min.",
        "For batch prep: bake all the tilapia on one sheet pan, cook a large pot of rice, steam all the broccoli, then portion into containers.",
      ] },
    { id: "d5", name: "Beef & Sweet Potato Skillet", perServing: { calories: 570, protein: 38, carbs: 42, fat: 22 },
      ingredients: [{ name: "ground beef", qty: 0.375 }, { name: "sweet potato", qty: 0.375 }, { name: "spinach", qty: 0.15 }],
      instructions: [
        "Dice and pre-cook sweet potato (microwave 5 min or par-boil) so it finishes fast in the skillet.",
        "Brown ground beef (6oz per serving) in a large skillet, ~7 min.",
        "Add the sweet potato to the skillet and cook another 5 min until slightly crisp on the edges; stir in spinach to wilt at the end.",
        "For batch prep: cook everything in one large batch in a big skillet or on sheet pans, then portion into containers.",
      ] },
    { id: "d6", name: "Salmon & Sweet Potato", inspiredBy: "Kai Greene's fish-and-sweet-potato meals", perServing: { calories: 520, protein: 36, carbs: 38, fat: 18 },
      ingredients: [{ name: "salmon", qty: 0.313 }, { name: "sweet potato", qty: 0.375 }, { name: "broccoli", qty: 0.357 }],
      instructions: [
        "Season salmon (5oz per serving) with salt, pepper, lemon; bake at 400°F for 12-15 min.",
        "Cube and roast sweet potato at 425°F for 20-25 min.",
        "Steam or roast broccoli 7-10 min.",
        "For batch prep: roast the salmon, sweet potato, and broccoli together on sheet pans (salmon needs less time — add it partway through), then portion into containers.",
      ] },
    { id: "d7", name: "Sirloin & Sweet Potato", inspiredBy: "Kai Greene's steak-and-carb meals", perServing: { calories: 580, protein: 42, carbs: 45, fat: 20 },
      ingredients: [{ name: "sirloin steak", qty: 0.375 }, { name: "sweet potato", qty: 0.375 }, { name: "broccoli", qty: 0.357 }],
      instructions: [
        "Season sirloin steak (6oz per serving) with salt and pepper; sear in a hot pan 3-4 min per side for medium.",
        "Cube and roast sweet potato at 425°F for 20-25 min.",
        "Steam or roast broccoli 7-10 min.",
        "For batch prep: sear all the steaks in batches so the pan stays hot, roast the sweet potato and broccoli together on sheet pans, then portion into containers.",
      ] },
  ],
  snack: [
    { id: "s1", name: "Protein Shake", perServing: { calories: 250, protein: 30, carbs: 15, fat: 6 },
      ingredients: [{ name: "whey protein powder", qty: 0.0171 }, { name: "fairlife milk", qty: 0.143 }],
      instructions: ["Blend or shake 1 scoop whey with 8-12oz Fairlife milk. No prep needed — mix fresh each time."] },
    { id: "s2", name: "Apple & Peanut Butter", perServing: { calories: 270, protein: 7, carbs: 30, fat: 16 },
      ingredients: [{ name: "apple", qty: 0.329 }, { name: "peanut butter", qty: 0.0629 }],
      instructions: ["Slice one apple and serve with 2 tbsp peanut butter. No prep — assemble fresh."] },
    { id: "s3", name: "Almonds & Cheese", perServing: { calories: 260, protein: 12, carbs: 8, fat: 20 },
      ingredients: [{ name: "almonds", qty: 0.0629 }, { name: "cheddar cheese", qty: 0.125 }],
      instructions: ["Portion 1oz almonds and 1oz cheddar cheese into small containers or bags for the week — this one just needs pre-portioning, no cooking."] },
    { id: "s4", name: "Cottage Cheese & Berries", perServing: { calories: 260, protein: 22, carbs: 28, fat: 4 },
      ingredients: [{ name: "cottage cheese", qty: 0.5 }, { name: "berries", qty: 0.25 }, { name: "honey", qty: 0.04 }],
      instructions: ["Portion cottage cheese into containers, top with berries and a drizzle of honey fresh each time (berries go soft if pre-mixed)."] },
  ],
};

function combosOfSnacks(snacks) {
  // returns every subset of size 0, 1, or 2 — realistic snack counts for a day
  const out = [[]];
  for (let i = 0; i < snacks.length; i++) out.push([snacks[i]]);
  for (let i = 0; i < snacks.length; i++)
    for (let j = i + 1; j < snacks.length; j++) out.push([snacks[i], snacks[j]]);
  return out;
}

// Builds a consolidated grocery list from a set of (recipe, servingsNeeded)
// pairs — servingsNeeded being how many days that recipe is used across the
// week. Ingredient quantities are per-serving, so this scales correctly
// whether a recipe is used 7 days or just 2-3.
function weeklyGroceryList(recipeCounts) {
  const map = new Map();
  for (const { recipe, count } of recipeCounts) {
    for (const ing of recipe.ingredients) {
      const key = ing.name.toLowerCase();
      map.set(key, (map.get(key) || 0) + ing.qty * count);
    }
  }
  return Array.from(map.entries()).map(([name, qty]) => {
    const est = estimatePrice(name);
    return { name, qty, unit: est.unit, unitPrice: est.price, cost: qty * est.price, guessed: !!est.guessed };
  });
}

function scoreCombo(recipes, target) {
  const totals = recipes.reduce(
    (acc, r) => ({
      calories: acc.calories + r.perServing.calories,
      protein: acc.protein + r.perServing.protein,
      carbs: acc.carbs + r.perServing.carbs,
      fat: acc.fat + r.perServing.fat,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );
  const err = (a, b) => (b > 0 ? Math.abs(a - b) / b : 0);
  const score =
    err(totals.calories, target.calories) * 2 +
    err(totals.protein, target.protein) +
    err(totals.carbs, target.carbs) +
    err(totals.fat, target.fat);
  return { totals, score };
}

// Brute-forces every breakfast x lunch x dinner x snack-subset combination
// for ONE day (≈1000+ combos with 6 recipes per slot — trivial client-side),
// scores each against the daily macro target. Used as the building block for
// the two-variant weekly layout below.
function rankDailyCombos({ target }) {
  const results = [];
  for (const b of COOKBOOK.breakfast) {
    for (const l of COOKBOOK.lunch) {
      for (const d of COOKBOOK.dinner) {
        for (const snackSet of combosOfSnacks(COOKBOOK.snack)) {
          const recipes = [b, l, d, ...snackSet];
          const { totals, score } = scoreCombo(recipes, target);
          results.push({ recipes, totals, score });
        }
      }
    }
  }
  results.sort((a, b) => a.score - b.score);
  return results;
}

// ---------------------------------------------------------------------------
// Real weekly meal-prep layout: rather than pretending you'll cook 7 unique
// days of meals (unrealistic for batch prep), this picks TWO daily combos —
// "Combo A" (best overall fit) and "Combo B" (next-best combo that's
// actually different, for variety) — and assigns A to 4 days, B to 3 days.
// That's a realistic batch-cooking pattern: two rounds of prep per week per
// meal slot, some day-to-day variety, and a grocery list scaled to exactly
// how many of each you're actually making.
// ---------------------------------------------------------------------------
const WEEK_DAY_LABELS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const COMBO_A_DAYS = [0, 2, 4, 6]; // Mon, Wed, Fri, Sun — 4 days
const COMBO_B_DAYS = [1, 3, 5]; // Tue, Thu, Sat — 3 days

function generateCookbookWeek({ target, weeklyBudget }) {
  const ranked = rankDailyCombos({ target });
  if (!ranked.length) return null;
  const comboA = ranked[0];
  const comboBraw = ranked.find((r) => {
    const idsA = new Set(comboA.recipes.map((x) => x.id));
    return r.recipes.some((x) => !idsA.has(x.id)) && r.recipes[0].id !== comboA.recipes[0].id;
  }) || ranked[Math.min(1, ranked.length - 1)];
  const comboB = comboBraw;

  const recipeCounts = [
    ...comboA.recipes.map((r) => ({ recipe: r, count: COMBO_A_DAYS.length })),
    ...comboB.recipes.map((r) => ({ recipe: r, count: COMBO_B_DAYS.length })),
  ];
  const groceries = weeklyGroceryList(recipeCounts);
  const weeklyCost = groceries.reduce((s, g) => s + g.cost, 0);
  const avgDaily = {
    calories: (comboA.totals.calories * COMBO_A_DAYS.length + comboB.totals.calories * COMBO_B_DAYS.length) / 7,
    protein: (comboA.totals.protein * COMBO_A_DAYS.length + comboB.totals.protein * COMBO_B_DAYS.length) / 7,
    carbs: (comboA.totals.carbs * COMBO_A_DAYS.length + comboB.totals.carbs * COMBO_B_DAYS.length) / 7,
    fat: (comboA.totals.fat * COMBO_A_DAYS.length + comboB.totals.fat * COMBO_B_DAYS.length) / 7,
  };
  // Dedupe recipes that appear in both combos so instructions aren't repeated
  const allRecipesMap = new Map();
  [...comboA.recipes, ...comboB.recipes].forEach((r) => allRecipesMap.set(r.id, r));

  return { comboA, comboB, groceries, weeklyCost, avgDaily, allRecipes: Array.from(allRecipesMap.values()) };
}

// ---------------------------------------------------------------------------
// WEEK VIEW — the 7-day breakdown pairing the active Train program's day
// split with whatever meals are actually planned/logged for each date.
// Unlike the Generate view (a two-variant hypothetical layout), this reflects
// REAL planned data per day and updates automatically as each day passes
// (today's date shifts forward on its own) and as you log workouts/meals.
//
// Training-day assumption: uses each program's real weekly schedule
// (including rest days) anchored to its start date from the Train tab.
// ---------------------------------------------------------------------------
function dateAtOffset(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

function WeekView({ meals, log, setLog, activeProgramKey, target, weeklyBudget, setMeals, programStartDate }) {
  const program = PROGRAMS[activeProgramKey];
  const [filling, setFilling] = useState(null); // date currently being filled

  const days = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const date = dateAtOffset(i);
      const d = new Date(date + "T00:00:00");
      const label = i === 0 ? "Today" : i === 1 ? "Tomorrow" : d.toLocaleDateString(undefined, { weekday: "long" });
      const dateLabel = d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
      // Each program's weeklySchedule is a fixed Mon-Sun pattern (including
      // rest days) anchored to real weekdays — Monday is always the same
      // slot every week, so the cycle never drifts or "runs out." Programs
      // without a fixed weekly pattern (Mentzer — individualized frequency)
      // fall back to a simple training-day cycle from today.
      const mondayFirstIndex = (d.getDay() + 6) % 7; // JS getDay(): 0=Sun -> convert to 0=Mon
      let trainingDay;
      if (program.weeklySchedule) {
        const slot = program.weeklySchedule[mondayFirstIndex];
        trainingDay = slot.rest ? { day: "Rest day", exercises: [], isRest: true } : program.days[slot.dayIndex];
      } else {
        trainingDay = program.days[i % program.days.length];
      }
      const dayLog = log[date] || { plan: [], entries: {} };
      const plannedMeals = dayLog.plan.map((id) => meals.find((m) => m.id === id)).filter(Boolean);
      const cost = plannedMeals.reduce((s, m) => s + mealCost(m), 0);
      const macros = plannedMeals.reduce(
        (acc, m) => ({
          calories: acc.calories + (m.calories || 0),
          protein: acc.protein + (m.protein || 0),
          carbs: acc.carbs + (m.carbs || 0),
          fat: acc.fat + (m.fat || 0),
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0 }
      );
      return { date, label, dateLabel, trainingDay, plannedMeals, cost, macros };
    });
  }, [log, meals, program, programStartDate]);

  const weekCost = days.reduce((s, d) => s + d.cost, 0);
  const overBudget = weeklyBudget > 0 && weekCost > weeklyBudget;

  const fillDay = (date) => {
    setFilling(date);
    const ranked = rankDailyCombos({ target });
    const best = ranked[0];
    if (!best) { setFilling(null); return; }
    const withIds = best.recipes.map((r) => ({
      id: `cb_${r.id}_${uid()}`,
      name: r.name,
      calories: r.perServing.calories,
      protein: r.perServing.protein,
      carbs: r.perServing.carbs,
      fat: r.perServing.fat,
      ingredients: r.ingredients.map((i) => {
        const est = estimatePrice(i.name);
        return { name: i.name, qty: "1 serving", unit: est.unit, price: i.qty * est.price, guessed: !!est.guessed };
      }),
    }));
    setMeals((prev) => [...prev, ...withIds]);
    setLog((prev) => {
      const d = prev[date] || { plan: [], entries: {} };
      const ids = withIds.map((m) => m.id);
      return { ...prev, [date]: { ...d, plan: [...d.plan, ...ids] } };
    });
    setFilling(null);
  };

  return (
    <div className="space-y-3">
      <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-3 flex items-center justify-between text-sm">
        <span className="text-zinc-500">Week grocery cost (planned so far)</span>
        <span className={`font-semibold ${overBudget ? "text-red-500" : "text-teal-500"}`}>
          ${weekCost.toFixed(2)}{weeklyBudget ? ` / $${weeklyBudget.toFixed(2)}` : ""}
        </span>
      </div>
      <p className="text-[11px] text-zinc-600 flex gap-1.5">
        <Info size={12} className="shrink-0 mt-0.5" />
        {PROGRAMS[activeProgramKey].weeklySchedule
          ? "Training days below follow this program's real weekly schedule (rest days included) — Monday is always the same slot, every week, so it never drifts or runs out."
          : "This program doesn't run on a fixed weekly calendar (frequency is individualized) — training days below are just cycling from today as a rough guide."}
        {" "}Cost only counts days you've actually planned meals for; use "Fill with Cookbook" on empty days to fill them in.
      </p>

      {days.map((d) => (
        <div key={d.date} className="bg-zinc-900 border border-zinc-800 rounded-xl p-3.5">
          <div className="flex items-baseline justify-between mb-2">
            <div>
              <span className="font-semibold text-sm">{d.label}</span>
              <span className="text-xs text-zinc-500 ml-1.5">{d.dateLabel}</span>
            </div>
            <span className={`text-xs font-semibold ${d.cost > 0 ? "text-teal-500" : "text-zinc-600"}`}>${d.cost.toFixed(2)}</span>
          </div>

          <div className={`flex items-center gap-1.5 text-xs mb-2 ${d.trainingDay.isRest ? "text-zinc-500" : "text-orange-400"}`}>
            <Dumbbell size={12} />
            {d.trainingDay.isRest ? "Rest day" : `${d.trainingDay.day} — ${d.trainingDay.exercises.map((e) => e.name).join(", ")}`}
          </div>

          {d.plannedMeals.length === 0 ? (
            <button
              onClick={() => fillDay(d.date)}
              disabled={filling === d.date}
              className="w-full flex items-center justify-center gap-1.5 text-xs text-zinc-400 border border-dashed border-zinc-800 rounded-lg py-2"
            >
              {filling === d.date ? <Loader2 size={12} className="animate-spin" /> : <BookOpen size={12} />}
              {filling === d.date ? "Filling…" : "Fill with Cookbook"}
            </button>
          ) : (
            <div className="space-y-1">
              {d.plannedMeals.map((m) => (
                <div key={m.id} className="flex items-center justify-between text-xs text-zinc-400">
                  <span className="truncate">{m.name}</span>
                  <span className="shrink-0 ml-2">{m.calories}kcal</span>
                </div>
              ))}
              <div className="text-[10px] text-zinc-600 pt-1 border-t border-zinc-800 mt-1.5">
                {d.macros.calories} kcal · {d.macros.protein}P / {d.macros.carbs}C / {d.macros.fat}F
                {target.calories > 0 ? ` (target ${target.calories} kcal)` : ""}
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function CookbookTab({ goals, setMeals, setLog, meals, log, activeProgramKey, programStartDates }) {
  const [view, setView] = useState("generate"); // "generate" | "week"
  const target = {
    calories: Number(goals.calories) || 0,
    protein: Number(goals.protein) || 0,
    carbs: Number(goals.carbs) || 0,
    fat: Number(goals.fat) || 0,
  };
  const weeklyBudget = Number(goals.budget) || 0;
  const hasTargets = target.calories > 0;

  const [week, setWeek] = useState(null);
  const [addedDays, setAddedDays] = useState({}); // dayIndex -> true
  const [openRecipe, setOpenRecipe] = useState(null); // recipe id currently showing instructions

  const generate = () => {
    const result = generateCookbookWeek({ target, weeklyBudget });
    setWeek(result);
    setAddedDays({});
    setOpenRecipe(null);
  };

  const overBudget = weeklyBudget > 0 && week && week.weeklyCost > weeklyBudget;

  const addRecipesToDate = (recipes, date) => {
    const withIds = recipes.map((r) => ({
      id: `cb_${r.id}_${uid()}`,
      name: r.name,
      calories: r.perServing.calories,
      protein: r.perServing.protein,
      carbs: r.perServing.carbs,
      fat: r.perServing.fat,
      ingredients: r.ingredients.map((i) => {
        const est = estimatePrice(i.name);
        return { name: i.name, qty: "1 serving", unit: est.unit, price: i.qty * est.price, guessed: !!est.guessed };
      }),
    }));
    setMeals((prev) => [...prev, ...withIds]);
    setLog((prev) => {
      const d = prev[date] || { plan: [], entries: {} };
      const ids = withIds.map((m) => m.id);
      return { ...prev, [date]: { ...d, plan: [...d.plan, ...ids] } };
    });
  };

  const addDayToToday = (dayIdx) => {
    if (!week) return;
    const recipes = COMBO_A_DAYS.includes(dayIdx) ? week.comboA.recipes : week.comboB.recipes;
    addRecipesToDate(recipes, todayStr());
    setAddedDays((prev) => ({ ...prev, [dayIdx]: true }));
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <button
          onClick={() => setView("generate")}
          className={`flex-1 rounded-lg py-2 text-sm font-medium border ${view === "generate" ? "bg-orange-600 border-orange-600 text-zinc-950" : "border-zinc-800 text-zinc-400"}`}
        >
          Generate
        </button>
        <button
          onClick={() => setView("week")}
          className={`flex-1 rounded-lg py-2 text-sm font-medium border ${view === "week" ? "bg-orange-600 border-orange-600 text-zinc-950" : "border-zinc-800 text-zinc-400"}`}
        >
          This week
        </button>
      </div>

      {view === "week" && (
        <WeekView meals={meals} log={log} setLog={setLog} activeProgramKey={activeProgramKey} target={target} weeklyBudget={weeklyBudget} setMeals={setMeals} programStartDate={programStartDates?.[activeProgramKey]} />
      )}

      {view === "generate" && (
      <div className="space-y-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3.5">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <BookOpen size={16} className="text-orange-500" /> Weekly cookbook & grocery list
        </div>
        <p className="text-xs text-zinc-500 mt-1">
          Builds entirely offline — no live AI call. Picks two daily meal combos that best fit your macro targets (from Prep → Daily goals), assigns one to 4 days and one to 3 days for realistic batch cooking, and gives you a grocery list and cooking instructions for the whole week. Several recipes are modeled on real pro bodybuilder diets — Ronnie Coleman, Kevin Levrone, Flex Wheeler, and Kai Greene all repeated a handful of staple meals rather than eating something different every day, which is exactly the batch-prep approach this builds.
        </p>
      </div>

      {!hasTargets && (
        <EmptyState icon={BookOpen} title="Set your goals first" body="Head to Prep → Daily goals and fill in calories/macros, then come back here." />
      )}

      {hasTargets && (
        <>
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3.5 space-y-2">
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-zinc-400">
              <span>Daily target</span><span className="text-right">{target.calories} kcal</span>
              <span>Protein / Carb / Fat</span><span className="text-right">{target.protein}g / {target.carbs}g / {target.fat}g</span>
              {weeklyBudget > 0 && <><span>Weekly budget</span><span className="text-right">${weeklyBudget.toFixed(2)}</span></>}
            </div>
            <button onClick={generate} className="w-full bg-orange-600 text-zinc-950 font-semibold rounded-lg py-2.5 text-sm">
              {week ? "Regenerate" : "Build my week"}
            </button>
          </div>

          {week && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs bg-zinc-950 border border-zinc-800 rounded-lg p-3">
                <span className="text-zinc-500">Avg daily total</span><span className="text-right">{Math.round(week.avgDaily.calories)} kcal</span>
                <span className="text-zinc-500">Protein / Carb / Fat</span><span className="text-right">{Math.round(week.avgDaily.protein)}g / {Math.round(week.avgDaily.carbs)}g / {Math.round(week.avgDaily.fat)}g</span>
                <span className="text-zinc-500">Weekly grocery cost</span>
                <span className={`text-right font-semibold ${overBudget ? "text-red-500" : "text-teal-500"}`}>
                  ${week.weeklyCost.toFixed(2)}{weeklyBudget ? ` / $${weeklyBudget.toFixed(2)}` : ""}
                </span>
              </div>
              {overBudget && (
                <p className="text-[11px] text-red-500 flex gap-1.5"><Info size={12} className="shrink-0 mt-0.5" /> This is the closest fit found — raise the budget or regenerate for a different combo.</p>
              )}

              <div className="text-xs font-semibold text-zinc-500 uppercase tracking-wide">7-day layout</div>
              <div className="grid grid-cols-1 gap-1.5">
                {WEEK_DAY_LABELS.map((label, i) => {
                  const isA = COMBO_A_DAYS.includes(i);
                  const combo = isA ? week.comboA : week.comboB;
                  return (
                    <div key={label} className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 flex items-center justify-between">
                      <div>
                        <span className="text-sm font-medium">{label}</span>
                        <span className={`ml-2 text-[10px] px-1.5 py-0.5 rounded-full ${isA ? "bg-orange-900/40 text-orange-400" : "bg-teal-900/40 text-teal-400"}`}>Combo {isA ? "A" : "B"}</span>
                      </div>
                      <button
                        onClick={() => addDayToToday(i)}
                        disabled={addedDays[i]}
                        className={`text-[11px] rounded-full px-2 py-1 font-medium ${addedDays[i] ? "bg-teal-700 text-zinc-100" : "bg-zinc-800 text-orange-500"}`}
                      >
                        {addedDays[i] ? <Check size={11} /> : "Add to today"}
                      </button>
                    </div>
                  );
                })}
              </div>
              <p className="text-[11px] text-zinc-600">Combo A (Mon/Wed/Fri/Sun) and Combo B (Tue/Thu/Sat) are each a fixed breakfast+lunch+dinner+snack — cook each one twice a week, not seven different meals.</p>

              <div className="text-xs font-semibold text-zinc-500 uppercase tracking-wide pt-1">Combo A meals</div>
              <div className="space-y-2">
                {week.comboA.recipes.map((r) => <RecipeCard key={r.id} recipe={r} open={openRecipe === r.id} onToggle={() => setOpenRecipe(openRecipe === r.id ? null : r.id)} />)}
              </div>
              <div className="text-xs font-semibold text-zinc-500 uppercase tracking-wide pt-1">Combo B meals</div>
              <div className="space-y-2">
                {week.comboB.recipes.map((r) => <RecipeCard key={r.id} recipe={r} open={openRecipe === r.id} onToggle={() => setOpenRecipe(openRecipe === r.id ? null : r.id)} />)}
              </div>

              <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3.5">
                <div className="text-xs font-semibold text-zinc-500 uppercase tracking-wide mb-2">Full week grocery list</div>
                <div className="space-y-1.5">
                  {week.groceries.map((g, i) => (
                    <div key={i} className="flex items-center justify-between text-sm">
                      <span className="text-zinc-300 capitalize">{g.name}</span>
                      <span className="text-zinc-500 text-xs">{g.qty.toFixed(2)} {g.unit} · ${g.cost.toFixed(2)}{g.guessed ? " *" : ""}</span>
                    </div>
                  ))}
                </div>
                <div className="flex justify-between pt-2 mt-2 border-t border-zinc-800 text-sm font-semibold">
                  <span>Total</span>
                  <span className={overBudget ? "text-red-500" : "text-teal-500"}>${week.weeklyCost.toFixed(2)}</span>
                </div>
              </div>

              <button onClick={generate} className="w-full flex items-center justify-center gap-1.5 text-xs text-zinc-400 border border-zinc-800 rounded-lg py-1.5">
                <RotateCcw size={12} /> Try a different week
              </button>
              <p className="text-[10px] text-zinc-600 flex gap-1"><Info size={11} className="shrink-0 mt-0.5" /> Macros are standard approximations, and items marked * had no close match in the price table (rough placeholder). Tap any meal above to see batch-cooking instructions.</p>
            </div>
          )}
        </>
      )}
      </div>
      )}
    </div>
  );
}

function RecipeCard({ recipe, open, onToggle }) {
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
      <button onClick={onToggle} className="w-full flex items-center justify-between p-3">
        <div className="text-left">
          <div className="font-medium text-sm">{recipe.name}</div>
          <div className="text-xs text-zinc-500">{recipe.perServing.calories} kcal · {recipe.perServing.protein}P / {recipe.perServing.carbs}C / {recipe.perServing.fat}F per serving</div>
          {recipe.inspiredBy && <div className="text-[10px] text-orange-500 mt-0.5">Inspired by: {recipe.inspiredBy}</div>}
        </div>
        {open ? <ChevronDown size={16} className="text-zinc-500 shrink-0" /> : <ChevronRight size={16} className="text-zinc-500 shrink-0" />}
      </button>
      {open && (
        <div className="px-3 pb-3 border-t border-zinc-800 pt-2.5 space-y-1.5">
          {recipe.instructions.map((step, i) => (
            <div key={i} className="text-xs text-zinc-400 flex gap-2">
              <span className="text-orange-500 font-semibold shrink-0">{i + 1}.</span>
              <span>{step}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// REMINDERS TAB — set a target time per meal; the app checks the clock while
// it's open and fires a browser notification (or in-app banner as fallback)
// when a planned, not-yet-eaten meal's time arrives.
//
// Honest limitation: this only works while this artifact is open and active
// in your browser/app — there's no service worker or push infrastructure
// here, so it can't wake up a closed tab or send a true OS push notification.
// Keep FORGE open (or in another tab) around mealtimes for it to fire.
// ---------------------------------------------------------------------------
function RemindersTab({ meals, mealTimes, setMealTimes, log }) {
  const [permission, setPermission] = useState(
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );
  const date = todayStr();
  const dayLog = log[date] || { plan: [], entries: {} };
  const plannedMeals = dayLog.plan.map((id) => meals.find((m) => m.id === id)).filter(Boolean);

  const requestPermission = async () => {
    if (typeof Notification === "undefined") return;
    const result = await Notification.requestPermission();
    setPermission(result);
  };

  const setTime = (mealId, time) => {
    setMealTimes((prev) => ({ ...prev, [mealId]: time }));
  };

  return (
    <div className="space-y-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3.5">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Bell size={16} className="text-orange-500" /> Meal reminders
        </div>
        <p className="text-xs text-zinc-500 mt-1">
          Set a target time for each of today's planned meals and FORGE will notify you when it's time to eat, as long as it's still marked open on Today.
        </p>
        <p className="text-[11px] text-zinc-600 mt-2 flex gap-1.5">
          <Info size={12} className="shrink-0 mt-0.5" />
          Works only while this app is open in your browser — there's no background push here, so leave it open (even in another tab) around mealtimes.
        </p>
      </div>

      {permission !== "granted" && permission !== "unsupported" && (
        <button onClick={requestPermission} className="w-full bg-orange-600 text-zinc-950 font-semibold rounded-xl py-2.5 text-sm">
          Enable notifications
        </button>
      )}
      {permission === "unsupported" && (
        <p className="text-xs text-zinc-500 text-center">Notifications aren't supported in this browser context — reminders will still show as an in-app banner while FORGE is open.</p>
      )}
      {permission === "denied" && (
        <p className="text-xs text-red-500 text-center">Notifications are blocked for this page — enable them in your browser's site settings to get alerts, or rely on the in-app banner.</p>
      )}

      {plannedMeals.length === 0 ? (
        <EmptyState icon={Bell} title="Nothing planned for today yet" body="Add meals to Today's plan first, then set reminder times for them here." />
      ) : (
        <div className="space-y-2">
          {plannedMeals.map((m) => {
            const eaten = dayLog.entries[m.id]?.status === "done" || dayLog.entries[m.id]?.status === "replaced";
            return (
              <div key={m.id} className={`bg-zinc-900 border rounded-xl p-3 flex items-center justify-between gap-3 ${eaten ? "border-zinc-800 opacity-50" : "border-zinc-800"}`}>
                <div className="min-w-0">
                  <div className="font-medium text-sm truncate">{m.name}</div>
                  <div className="text-xs text-zinc-500">{eaten ? "already logged today" : "not yet eaten"}</div>
                </div>
                <input
                  type="time"
                  value={mealTimes[m.id] || ""}
                  onChange={(e) => setTime(m.id, e.target.value)}
                  className="bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1.5 text-sm shrink-0"
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function MealForm({ onSave }) {
  const [name, setName] = useState("");
  const [calories, setCalories] = useState("");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");
  const [ingredients, setIngredients] = useState([{ name: "", qty: "" }]);

  const updateIng = (i, field, val) => {
    setIngredients((prev) => prev.map((ing, idx) => (idx === i ? { ...ing, [field]: val } : ing)));
  };
  const addRow = () => setIngredients((prev) => [...prev, { name: "", qty: "" }]);
  const removeRow = (i) => setIngredients((prev) => prev.filter((_, idx) => idx !== i));

  const submit = () => {
    if (!name.trim()) return;
    const clean = ingredients.filter((i) => i.name.trim());
    onSave({
      name: name.trim(),
      calories: Number(calories) || 0,
      protein: Number(protein) || 0,
      carbs: Number(carbs) || 0,
      fat: Number(fat) || 0,
      ingredients: clean.map((i) => {
        const est = estimatePrice(i.name);
        return { name: i.name.trim(), qty: i.qty.trim() || "1", unit: est.unit, price: est.price, guessed: !!est.guessed };
      }),
    });
  };

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-3">
      <input className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm" placeholder="Meal name (e.g. Chicken Rice Bowl)" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="grid grid-cols-4 gap-2">
        <input type="number" className="bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-2 text-sm" placeholder="kcal" value={calories} onChange={(e) => setCalories(e.target.value)} />
        <input type="number" className="bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-2 text-sm" placeholder="protein g" value={protein} onChange={(e) => setProtein(e.target.value)} />
        <input type="number" className="bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-2 text-sm" placeholder="carbs g" value={carbs} onChange={(e) => setCarbs(e.target.value)} />
        <input type="number" className="bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-2 text-sm" placeholder="fat g" value={fat} onChange={(e) => setFat(e.target.value)} />
      </div>
      <div className="space-y-2">
        <div className="text-xs font-semibold text-zinc-500 uppercase tracking-wide">Ingredients</div>
        {ingredients.map((ing, i) => (
          <div key={i} className="flex gap-2">
            <input className="flex-1 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm" placeholder="Ingredient (e.g. chicken breast)" value={ing.name} onChange={(e) => updateIng(i, "name", e.target.value)} />
            <input className="w-20 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-sm" placeholder="qty" value={ing.qty} onChange={(e) => updateIng(i, "qty", e.target.value)} />
            <button onClick={() => removeRow(i)} className="text-zinc-600 hover:text-red-500 px-1"><X size={16} /></button>
          </div>
        ))}
        <button onClick={addRow} className="text-xs text-orange-500 font-medium flex items-center gap-1"><Plus size={13} /> Add ingredient</button>
      </div>
      <button onClick={submit} className="w-full bg-orange-600 text-zinc-950 font-semibold rounded-lg py-2 text-sm">Save meal</button>
    </div>
  );
}

function MealCard({ meal, onDelete }) {
  const [open, setOpen] = useState(false);
  const [overrides, setOverrides] = useState({});

  const total = useMemo(() => {
    return (meal.ingredients || []).reduce((sum, ing, i) => {
      const price = overrides[i] !== undefined ? Number(overrides[i]) : ing.price;
      return sum + (isNaN(price) ? 0 : price);
    }, 0);
  }, [meal.ingredients, overrides]);

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
      <button onClick={() => setOpen((s) => !s)} className="w-full flex items-center justify-between p-3.5">
        <div className="text-left">
          <div className="font-medium text-sm">{meal.name}</div>
          <div className="text-xs text-zinc-500">{meal.calories} kcal{meal.protein ? ` · ${meal.protein}P` : ""}{meal.carbs ? ` · ${meal.carbs}C` : ""}{meal.fat ? ` · ${meal.fat}F` : ""}</div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-orange-500">~${total.toFixed(2)}</span>
          {open ? <ChevronDown size={16} className="text-zinc-500" /> : <ChevronRight size={16} className="text-zinc-500" />}
        </div>
      </button>
      {open && (
        <div className="px-3.5 pb-3.5 space-y-2 border-t border-zinc-800 pt-3">
          {(meal.ingredients || []).map((ing, i) => (
            <div key={i} className="flex items-center justify-between text-sm">
              <span className="text-zinc-300">{ing.name} <span className="text-zinc-600">· {ing.qty}</span></span>
              <span className="flex items-center gap-1 text-zinc-400">
                <span className="text-xs text-zinc-600">/{ing.unit}</span>
                $
                <input
                  type="number"
                  step="0.01"
                  defaultValue={ing.price}
                  onChange={(e) => setOverrides((prev) => ({ ...prev, [i]: e.target.value }))}
                  className="w-14 bg-zinc-950 border border-zinc-800 rounded px-1 py-0.5 text-right"
                />
                {ing.guessed && <span title="No close match found — rough placeholder estimate" className="text-zinc-600">*</span>}
              </span>
            </div>
          ))}
          <div className="flex justify-between pt-2 border-t border-zinc-800 text-sm font-semibold">
            <span>Est. total</span>
            <span className="text-orange-500">${total.toFixed(2)}</span>
          </div>
          <button onClick={onDelete} className="text-xs text-red-500 flex items-center gap-1 pt-1"><Trash2 size={12} /> Delete meal</button>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// TRAIN TAB — program presets + set logging with RIR-based next-weight calc
// ---------------------------------------------------------------------------
// Extract cross-session history for one exercise within one program+day slot.
// Used to drive AMRAP week-to-week progression and the volume trend hint.
function getExerciseHistory(workoutLogs, programKey, dayIndex, exerciseName, targetReps) {
  const suffix = `|${programKey}|${dayIndex}`;
  const rows = Object.entries(workoutLogs)
    .filter(([key]) => key.endsWith(suffix))
    .map(([key, session]) => {
      const date = key.split("|")[0];
      const sets = session[exerciseName];
      if (!sets) return null;
      const indices = Object.keys(sets).map(Number).sort((a, b) => a - b);
      if (!indices.length) return null;
      const last = sets[indices[indices.length - 1]];
      if (!last?.weight || !last?.reps) return null;
      return { date, weight: Number(last.weight), reps: Number(last.reps), extraReps: Number(last.reps) - targetReps };
    })
    .filter(Boolean)
    .sort((a, b) => a.date.localeCompare(b.date));
  return rows;
}

function TrainTab({ activeProgramKey, setActiveProgramKey, workoutLogs, setWorkoutLogs, programStartDates, setProgramStartDates, trainingMaxes, setTrainingMaxes }) {
  const [dayIndex, setDayIndex] = useState(0);
  const [showGuide, setShowGuide] = useState(false);
  const program = PROGRAMS[activeProgramKey];
  const date = todayStr();
  const dayKey = `${date}|${activeProgramKey}|${dayIndex}`;
  const sessionSets = workoutLogs[dayKey] || {};
  const startDate = programStartDates[activeProgramKey];
  const weekInfo = getProgramWeekInfo(activeProgramKey, startDate);
  const isBulldog = activeProgramKey === "bulldog";

  const todayD = new Date();
  const mondayFirstIndex = (todayD.getDay() + 6) % 7;
  const todaySlot = program.weeklySchedule ? program.weeklySchedule[mondayFirstIndex] : null;
  const todayIsRest = todaySlot?.rest === true;

  const logSet = (exerciseName, setIndex, data) => {
    setWorkoutLogs((prev) => {
      const session = { ...(prev[dayKey] || {}) };
      const ex = { ...(session[exerciseName] || {}) };
      ex[setIndex] = data;
      session[exerciseName] = ex;
      return { ...prev, [dayKey]: session };
    });
  };

  const startProgram = () => {
    setProgramStartDates((prev) => ({ ...prev, [activeProgramKey]: date }));
  };

  const setMax = (lift, value) => {
    setTrainingMaxes((prev) => ({ ...prev, [lift]: value }));
  };

  return (
    <div className="space-y-4">
      <div>
        <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wide">Program</label>
        <select
          value={activeProgramKey}
          onChange={(e) => { setActiveProgramKey(e.target.value); setDayIndex(0); }}
          className="w-full mt-1 bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2.5 text-sm"
        >
          {Object.entries(PROGRAMS).map(([key, p]) => (
            <option key={key} value={key}>{p.label}</option>
          ))}
        </select>
        <p className="text-xs text-zinc-500 mt-1.5">{program.style}</p>
      </div>

      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3.5">
        {program.weeklySchedule && (
          <div className={`text-xs font-medium mb-2 flex items-center gap-1.5 ${todayIsRest ? "text-zinc-500" : "text-teal-500"}`}>
            <Bell size={12} />
            {todayIsRest ? "Today is a scheduled rest day on this program." : `Today's scheduled session: ${program.days[todaySlot.dayIndex].day}`}
          </div>
        )}
        {weekInfo ? (
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold text-orange-500">{weekInfo.label}</div>
              {weekInfo.done && <div className="text-xs text-red-500 mt-0.5">Program length reached — restart, or run another block.</div>}
            </div>
            <button onClick={startProgram} className="text-xs text-zinc-500 border border-zinc-800 rounded-full px-2.5 py-1">Restart</button>
          </div>
        ) : (
          <button onClick={startProgram} className="w-full bg-orange-600 text-zinc-950 font-semibold rounded-lg py-2 text-sm">
            Start this program today
          </button>
        )}
        <button onClick={() => setShowGuide((s) => !s)} className="text-xs text-orange-500 font-medium mt-2">
          {showGuide ? "Hide program guide" : "Why this program works this way"}
        </button>
        {showGuide && (
          <div className="mt-2.5 pt-2.5 border-t border-zinc-800 space-y-2 text-xs text-zinc-400">
            <div><span className="text-zinc-300 font-medium">Philosophy: </span>{program.philosophy}</div>
            <div><span className="text-zinc-300 font-medium">Why these movements are paired: </span>{program.pairingLogic}</div>
            <div><span className="text-zinc-300 font-medium">Structure: </span>{program.structureNotes}</div>
          </div>
        )}
      </div>

      {isBulldog && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3.5">
          <div className="text-xs font-semibold text-zinc-500 uppercase tracking-wide mb-2">Training maxes (1RM)</div>
          <div className="grid grid-cols-2 gap-2">
            {["Back Squat", "Bench Press", "Deadlift", "Overhead Press"].map((lift) => (
              <div key={lift}>
                <label className="text-[10px] text-zinc-600">{lift}</label>
                <input
                  type="number"
                  value={trainingMaxes[lift] || ""}
                  onChange={(e) => setMax(lift, e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded px-2 py-1.5 text-sm"
                />
              </div>
            ))}
          </div>
          <p className="text-[11px] text-zinc-600 mt-2">Used to prescribe each wave's starting weight — week-to-week jumps within a wave are still driven by your logged AMRAP performance, not this number directly.</p>
        </div>
      )}

      <div className="flex gap-2 overflow-x-auto pb-1">
        {program.days.map((d, i) => (
          <button
            key={i}
            onClick={() => setDayIndex(i)}
            className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border ${
              dayIndex === i ? "bg-orange-600 border-orange-600 text-zinc-950" : "border-zinc-800 text-zinc-400"
            }`}
          >
            {d.day}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {program.days[dayIndex].exercises.map((ex) => {
          const history = ex.amrap
            ? getExerciseHistory(workoutLogs, activeProgramKey, dayIndex, ex.name, ex.reps).filter((h) => h.date !== date)
            : [];
          const phasePrescription = isBulldog && ex.amrap && weekInfo
            ? bullmastiffPrescription(weekInfo.phase, weekInfo.wave)
            : null;
          const trainingMax = ex.mainLift ? Number(trainingMaxes[ex.mainLift]) || null : null;
          return (
            <ExerciseLogger
              key={ex.name}
              exercise={ex}
              loggedSets={sessionSets[ex.name] || {}}
              onLogSet={(setIndex, data) => logSet(ex.name, setIndex, data)}
              history={history}
              phasePrescription={phasePrescription}
              trainingMax={trainingMax}
              weekInWave={weekInfo?.weekInWave}
            />
          );
        })}
      </div>
    </div>
  );
}

function ExerciseLogger({ exercise, loggedSets, onLogSet, history, phasePrescription, trainingMax, weekInWave }) {
  const [open, setOpen] = useState(true);
  const setIndices = Array.from({ length: exercise.sets }, (_, i) => i);
  const lastSetIndex = exercise.sets - 1;
  const lastSession = history.length ? history[history.length - 1] : null;
  const trend = exercise.amrap ? volumeTrendHint(history) : null;

  // Within a wave (week 2-3), the AMRAP auto-regulation formula drives the
  // jump. At the top of a new wave (week 1) or with no history yet, fall
  // back to the phase's prescribed starting %1RM.
  const useAutoReg = lastSession && weekInWave && weekInWave !== 1;
  const amrapSuggestion = exercise.amrap && useAutoReg
    ? amrapNextSessionWeight({ weight: lastSession.weight, reps: lastSession.reps, targetReps: exercise.reps })
    : null;
  const phaseWeight = phasePrescription && trainingMax ? round25(trainingMax * phasePrescription.pct) : null;

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
      <button onClick={() => setOpen((s) => !s)} className="w-full flex items-center justify-between p-3.5">
        <div className="text-left">
          <div className="font-medium text-sm">{exercise.name}{exercise.amrap ? " +" : ""}</div>
          <div className="text-xs text-zinc-500">
            target {exercise.sets}×{exercise.reps}{exercise.amrap ? " (last set AMRAP)" : ""} · RIR {exercise.rir}{exercise.note ? ` · ${exercise.note}` : ""}
          </div>
        </div>
        {open ? <ChevronDown size={16} className="text-zinc-500" /> : <ChevronRight size={16} className="text-zinc-500" />}
      </button>
      {open && (
        <div className="px-3.5 pb-3.5 border-t border-zinc-800 pt-3 space-y-2.5">
          {exercise.amrap && (amrapSuggestion || phaseWeight) && (
            <div className="bg-zinc-950 border border-orange-900/40 rounded-lg p-2.5 text-xs">
              {amrapSuggestion ? (
                <>
                  <div className="flex items-center gap-1.5 text-orange-500 font-medium">
                    <Flame size={12} /> Last AMRAP: {lastSession.weight} lb × {lastSession.reps} (target {exercise.reps})
                  </div>
                  <div className="text-zinc-400 mt-1">Suggested today: <span className="text-zinc-100 font-semibold">{amrapSuggestion} lb</span> — auto-regulated, +1% per rep over target.</div>
                </>
              ) : (
                <div className="text-zinc-400">
                  Wave start — prescribed: <span className="text-zinc-100 font-semibold">{phaseWeight ? `${phaseWeight} lb` : `${Math.round(phasePrescription.pct * 100)}% of 1RM`}</span> for {phasePrescription.reps}+ reps.
                  {!trainingMax && " Enter a training max above to see a weight."}
                </div>
              )}
              {trend && <div className={`mt-1 ${trend.tone === "up" ? "text-teal-500" : trend.tone === "down" ? "text-red-500" : "text-zinc-500"}`}>{trend.text}</div>}
            </div>
          )}
          {setIndices.map((i) => (
            <SetRow
              key={i}
              setNumber={i + 1}
              targetReps={exercise.reps}
              targetRir={exercise.rir}
              data={loggedSets[i]}
              prevData={loggedSets[i - 1]}
              onSave={(d) => onLogSet(i, d)}
              isAmrapSet={exercise.amrap && i === lastSetIndex}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function SetRow({ setNumber, targetReps, targetRir, data, prevData, onSave, isAmrapSet }) {
  const [weight, setWeight] = useState(data?.weight ?? "");
  const [reps, setReps] = useState(data?.reps ?? "");
  const [rir, setRir] = useState(data?.rir ?? "");
  const [notes, setNotes] = useState(data?.notes ?? "");
  const [saved, setSaved] = useState(!!data);

  const suggestion = !isAmrapSet && prevData?.weight && prevData?.reps
    ? nextSetWeight({ weight: Number(prevData.weight), reps: Number(prevData.reps), rir: Number(prevData.rir), targetReps, targetRir })
    : null;

  const commit = () => {
    if (!weight || !reps) return;
    onSave({ weight, reps, rir, notes });
    setSaved(true);
  };

  return (
    <div className={`bg-zinc-950 border rounded-lg p-2.5 ${isAmrapSet ? "border-orange-900/50" : "border-zinc-800"}`}>
      <div className="flex items-center gap-1.5 mb-1.5">
        <span className="text-xs font-semibold text-zinc-500 w-16">Set {setNumber}{isAmrapSet ? " (AMRAP)" : ""}</span>
        {suggestion && !saved && (
          <span className="text-[11px] text-teal-500 flex items-center gap-1">
            <Flame size={11} /> suggested: {suggestion} lb
          </span>
        )}
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        <input type="number" placeholder="lb" value={weight} onChange={(e) => { setWeight(e.target.value); setSaved(false); }} className="bg-zinc-900 border border-zinc-800 rounded px-2 py-1.5 text-sm text-center" />
        <input type="number" placeholder={isAmrapSet ? "reps (max)" : "reps"} value={reps} onChange={(e) => { setReps(e.target.value); setSaved(false); }} className="bg-zinc-900 border border-zinc-800 rounded px-2 py-1.5 text-sm text-center" />
        <input type="number" placeholder="RIR" value={rir} onChange={(e) => { setRir(e.target.value); setSaved(false); }} className="bg-zinc-900 border border-zinc-800 rounded px-2 py-1.5 text-sm text-center" />
        <button onClick={commit} className={`rounded px-2 py-1.5 text-sm font-semibold ${saved ? "bg-teal-700 text-zinc-100" : "bg-orange-600 text-zinc-950"}`}>
          {saved ? <Check size={15} className="mx-auto" /> : "Log"}
        </button>
      </div>
      <input
        placeholder="notes — how it felt, form cues, etc."
        value={notes}
        onChange={(e) => { setNotes(e.target.value); setSaved(false); }}
        onBlur={commit}
        className="w-full mt-1.5 bg-zinc-900 border border-zinc-800 rounded px-2 py-1.5 text-xs text-zinc-400"
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
function EmptyState({ icon: Icon, title, body }) {
  return (
    <div className="border border-dashed border-zinc-800 rounded-xl p-6 text-center">
      <Icon size={22} className="mx-auto text-zinc-700 mb-2" />
      <div className="text-sm font-medium text-zinc-400">{title}</div>
      <div className="text-xs text-zinc-600 mt-1">{body}</div>
    </div>
  );
}
