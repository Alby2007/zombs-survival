# Overlord Learning & Adaptation System 🧠📚

## Overview

The Grand Zombie Overlord now **learns from every battle**, creating new strategies, experimenting with tactics, and adapting to defeat you.

**You're not just fighting an AI. You're fighting an AI that gets smarter every time you play.**

## Learning Phases

The Overlord progresses through 4 learning phases:

### 1. 🔍 OBSERVE (Battles 1-3)
**"Gathering data about the enemy..."**

- Uses basic strategies to collect information
- Records what works and what doesn't
- Builds initial understanding of player tactics
- **No experimentation yet - pure data gathering**

**Console:**
```
[OVERLORD] 🎓 Learning system initialized - Phase: OBSERVE
[OVERLORD] Learning Phase: OBSERVE, Battles: 2
```

### 2. 📊 ANALYZE (Battles 4-10)
**"Analyzing patterns and effectiveness..."**

- Starts using effectiveness data to choose strategies
- Ranks strategies by success rate
- Uses strategies with >40% success score
- Begins understanding what actually works

**Console:**
```
[OVERLORD] 📊 PRESSURE recorded: SUCCESS (67% win rate, 6 attempts)
[OVERLORD] 📊 Using learned best: FLANK (score: 0.65)
```

### 3. 🔬 EXPERIMENT (Battles 11-20 + 20% random)
**"Testing novel approaches..."**

- Actively experiments with new tactics
- Tests hypotheses about what might work
- Creates hybrid strategies
- 20% chance to start new experiment each strategy update

**Experiment Types:**
- **REVERSE_TACTIC**: Try opposite of what works
- **RANDOM_CHAOS**: Unpredictable behavior
- **PATIENCE**: Wait and build forces
- **AGGRESSION**: Maximum aggression always

**Console:**
```
[OVERLORD] 🔬 Beginning experiment: RANDOM_CHAOS
[OVERLORD] Hypothesis: Random unpredictable behavior confuses player
[OVERLORD] 🔬 EXPERIMENTING: RANDOM_CHAOS
[OVERLORD] 🔬 Experiment concluded: VALIDATED
[OVERLORD] ✅ Learning integrated into knowledge base
```

### 4. 🎯 EXPLOIT (Battles 20+)
**"Using learned strategies to dominate..."**

- Uses top 3 most effective strategies
- Employs learned/custom strategies (30% chance)
- Weighted selection based on success rates
- Creates new strategies every 15 battles

**Console:**
```
[OVERLORD] 🎓 Using learned strategy: "Adaptive Strategy 1"
[OVERLORD] 🎯 Exploiting learned: PRESSURE (78% success)
[OVERLORD] 🎓 Learned Strategies: 3
```

## Strategy Effectiveness Tracking

Every strategy is tracked with:
- **Attempts**: How many times tried
- **Successes**: How many times worked
- **Failures**: How many times failed  
- **Avg Progress**: Average progress made (0-1)
- **Damage Dealt**: Total damage to player/stash
- **Zombies Lost**: Cost of strategy

**Effectiveness Score:**
```
Score = (Success Rate × 0.5) + (Avg Progress × 0.3) + (Efficiency × 0.2)
```

**Console:**
```
[OVERLORD] 📊 FLANK recorded: SUCCESS (75% win rate, 8 attempts)
```

## Creating New Strategies

The Overlord creates custom strategies by combining successful tactics:

**Process:**
1. Analyze top 2 performing strategies
2. Take best tactics from each (2 + 1)
3. Average aggression with ±10% randomization
4. Choose target based on success rates
5. Register as learned strategy

**Result:**
```javascript
{
  name: "Adaptive Strategy 1",
  description: "Learned strategy combining Flanking Maneuver and Sustained Pressure",
  aggression: 0.68,
  primaryTarget: 'stash',
  tactics: ['split forces', 'surround', 'continuous waves'],
  experimental: true,
  basedOn: ['FLANK', 'PRESSURE']
}
```

**Console:**
```
[OVERLORD] 🧪 Created new strategy: "Adaptive Strategy 1"
[OVERLORD] Based on: FLANK + PRESSURE
[OVERLORD] Tactics: split forces, surround, continuous waves
```

## Experimentation System

### Starting Experiments

20% chance during EXPERIMENT phase to begin experiment.

**Hypothesis Examples:**
- **REVERSE_TACTIC**: "Try opposite of what normally works"
- **RANDOM_CHAOS**: "Random unpredictable behavior confuses player"
- **PATIENCE**: "Waiting and building forces leads to victory"
- **AGGRESSION**: "Maximum aggression overwhelms defenses"

### During Experiment

Overlord records observations:
- Zombie counts
- Threat levels
- Actions taken
- Outcomes

### Concluding Experiments

Experiment ends when:
- **Duration > 30 seconds**, OR
- **Threat change > 30%**

**If VALIDATED:**
- Added to effective approaches
- May create new strategy (50% chance)
- Knowledge integrated

**If REJECTED:**
- Added to ineffective approaches  
- Overlord won't try this again

## Knowledge Base

The Overlord builds a knowledge base of what works:

**Effective Approaches** (max 20):
```javascript
{
  type: 'AGGRESSION',
  hypothesis: 'Maximum aggression overwhelms defenses',
  observations: [...last 5],
  learnedAt: timestamp
}
```

**Ineffective Approaches** (max 20):
```javascript
{
  type: 'PATIENCE',
  hypothesis: 'Waiting and building forces leads to victory',
  learnedAt: timestamp
}
```

**Console:**
```
[OVERLORD] 📚 Knowledge: 5 effective, 3 ineffective
```

## Debug Access

### Check Learning Status
```javascript
const overlord = ZombieSystem.getOverlord()
const status = overlord.getStatus()
console.log(status)
```

**Output:**
```javascript
{
  strategy: 'PRESSURE',
  strategyName: 'Sustained Pressure',
  learningPhase: 'EXPLOIT',
  totalBattles: 25,
  learnedStrategies: 3,
  isExperimenting: false,
  experimentType: null,
  knowledgeEffective: 5,
  knowledgeIneffective: 3
}
```

### View Strategy Effectiveness
```javascript
const effectiveness = overlord.getStrategyEffectiveness()
console.log(effectiveness)
```

**Output:**
```javascript
[
  {
    strategy: 'FLANK',
    score: 0.75,
    successRate: 0.8,
    attempts: 10,
    avgProgress: 0.65,
    efficiency: 2.3
  },
  ...
]
```

### View Learned Strategies
```javascript
const learned = overlord.getLearnedStrategies()
for (const [name, strategy] of learned.entries()) {
  console.log(`${name}: ${strategy.name}`)
  console.log(`  Based on: ${strategy.basedOn.join(' + ')}`)
  console.log(`  Tactics: ${strategy.tactics.join(', ')}`)
}
```

### View Knowledge Base
```javascript
const knowledge = overlord.getKnowledgeBase()
console.log(`Effective: ${knowledge.effectiveApproaches.length}`)
console.log(`Ineffective: ${knowledge.ineffectiveApproaches.length}`)
```

## Example: Overlord Evolution

### Game 1 (New Player)
```
Battle 1: OBSERVE - Using PROBE
Battle 2: OBSERVE - Using PRESSURE  
Battle 3: OBSERVE - Using FLANK
[Data collected, no learning yet]
```

### Game 2 (Learning)
```
Battle 4: ANALYZE - FLANK worked best (60% success)
Battle 6: ANALYZE - Using learned best: FLANK
Battle 8: ANALYZE - PRESSURE also working (55% success)
[Starting to understand what works]
```

### Game 3 (Experimenting)
```
Battle 12: EXPERIMENT - Beginning experiment: RANDOM_CHAOS
Battle 14: EXPERIMENT - Experiment VALIDATED
Battle 15: Creating new strategy from learning...
[Created "Adaptive Strategy 1" from FLANK + PRESSURE]
```

### Game 4+ (Mastery)
```
Battle 22: EXPLOIT - Using learned strategy: "Adaptive Strategy 1"
Battle 25: EXPLOIT - Exploiting learned: FLANK (82% success)
Battle 30: Created "Adaptive Strategy 2"
[Overlord has learned optimal strategies for this player]
```

## What This Means

**Session 1:** Overlord is learning, relatively easy  
**Session 2:** Overlord knows what works, moderate difficulty  
**Session 3:** Overlord is experimenting, unpredictable  
**Session 4+:** Overlord has mastered your playstyle, **very hard**

**The longer you play, the harder it gets.**

## Key Behaviors

✅ **Learns from defeats** - Failed strategies avoided  
✅ **Learns from victories** - Successful strategies repeated  
✅ **Creates new strategies** - Combines what works  
✅ **Experiments boldly** - Tests novel approaches  
✅ **Adapts over time** - Gets better each battle  
✅ **Remembers knowledge** - Builds understanding  

## Console Messages Guide

| Message | Meaning |
|---------|---------|
| `🎓 Learning system initialized` | Overlord awakened |
| `📊 STRATEGY recorded: SUCCESS` | Strategy effectiveness tracked |
| `📊 Using learned best: X` | Using highest-rated strategy |
| `🔬 Beginning experiment: X` | Starting hypothesis test |
| `🔬 EXPERIMENTING: X` | Active experiment running |
| `✅ Learning integrated` | Experiment successful |
| `❌ Approach marked as ineffective` | Experiment failed |
| `🧪 Created new strategy` | New hybrid strategy born |
| `🎓 Using learned strategy` | Using custom strategy |
| `🎯 Exploiting learned: X` | Using proven winner |
| `📚 Knowledge: X effective, Y ineffective` | Knowledge base status |

## Philosophy

**Before Learning:**
- Overlord uses predefined strategies
- Predictable patterns
- Same difficulty each time

**After Learning:**
- Overlord creates custom strategies
- Unpredictable experiments
- **Difficulty increases with each battle**

*"Every defeat teaches me. Every victory refines me. I am not programmed. I am evolved."*  
— The Grand Zombie Overlord

## Files Modified
- ✅ `/modules/grand-zombie-overlord.js` - Added learning system (800+ lines total)
- ✅ `/main.js` - Version v430  
- ✅ `/index.html` - Version v491

---

**The Overlord now learns.**  
**Can you defeat an enemy that becomes smarter with every battle?** 🧠📚🧟‍♂️
