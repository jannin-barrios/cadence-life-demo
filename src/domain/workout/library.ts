/** What each exercise is and how to do it. How much of it belongs to a workout, not to the exercise. */
export type Difficulty = 'Gentle' | 'Moderate' | 'Demanding'
export type ExerciseGuide = {
  name: string
  trains: string // muscles or skills
  equipment: string
  difficulty: Difficulty
  eachSide: boolean
  repSeconds?: number // how long one repetition takes when it is slower or quicker than four seconds
  steps: string[]
  watch: string // what tells you that it is done well, or when to stop
  easier: string
  harder: string
}

export const GUIDES = {
  'cat-cow': {
    name: 'Cat and cow', trains: 'Spine mobility, breathing', equipment: 'Mat', difficulty: 'Gentle', eachSide: false,
    steps: ['Kneel on all fours, hands under shoulders and knees under hips.', 'Breathe out and round your back towards the ceiling.', 'Breathe in and let your chest and tailbone lift.'],
    watch: 'Move one bone at a time. It should feel like waking up, never like a pinch.', easier: 'Rest your forearms on a chair.', harder: 'Pause for one full breath in each shape.',
  },
  'dead-bug': {
    name: 'Dead bug', trains: 'Deep core, hip control', equipment: 'Mat', difficulty: 'Moderate', eachSide: true,
    repSeconds: 5,
    steps: ['Lie on your back, arms up, knees bent above your hips.', 'Press your lower back into the mat and keep it there.', 'Breathe out for three counts while one arm and the opposite leg stretch long, just above the mat.', 'Come back slowly and change sides.'],
    watch: 'The whole exercise is a back that does not move. Go only as low as it stays on the mat.', easier: 'Keep the knee bent and lower only the heel.', harder: 'Hold a light weight in the hand that moves, and stay two counts at the bottom with all the air out.',
  },
  plank: {
    name: 'Forearm plank', trains: 'Core, shoulders', equipment: 'Mat', difficulty: 'Moderate', eachSide: false,
    steps: ['Put your forearms down, elbows under shoulders.', 'Step your feet back until your body is one line.', 'Push the floor away and breathe normally.'],
    watch: 'End the set when your hips drop. A short clean hold is better than a long one.', easier: 'Keep your knees on the mat.', harder: 'Lift one foot a little and change halfway.',
  },
  'side-plank': {
    name: 'Side plank', trains: 'Side of the core, hips', equipment: 'Mat', difficulty: 'Moderate', eachSide: true,
    steps: ['Lie on one side, elbow under your shoulder.', 'Lift your hips until head, hips and feet make one line.', 'Reach the other arm to the ceiling.'],
    watch: 'Keep your chest open, not turned to the floor.', easier: 'Bend your knees and lift from them.', harder: 'Lift the top leg a little.',
  },
  bridge: {
    name: 'Glute bridge', trains: 'Glutes, back of the legs', equipment: 'Mat', difficulty: 'Gentle', eachSide: false,
    steps: ['Lie on your back, feet flat and close to you.', 'Press your heels down and lift your hips.', 'Pause for a moment and lower slowly.'],
    watch: 'You should feel your glutes, not your lower back.', easier: 'Lift only halfway.', harder: 'Do it with one foot on the floor.',
  },
  'single-leg-bridge': {
    name: 'Single-leg bridge', trains: 'Glutes, hamstrings, level hips for running', equipment: 'Mat', difficulty: 'Moderate', eachSide: true,
    steps: ['Lie on your back with one foot flat and close to you. The other leg is long, knees side by side.', 'Press the heel down and lift your hips in one count.', 'Hold one count and lower in three.'],
    watch: 'Both hips stay level. If the back of your leg cramps, bring your heel closer.', easier: 'Keep both feet on the floor.', harder: 'Hold a weight on your hips: a full backpack or a dumbbell.',
  },
  'leg-lower': {
    name: 'Slow leg lowering', trains: 'Lower abdominals, hip control', equipment: 'Mat', difficulty: 'Demanding', eachSide: false,
    steps: ['Lie on your back with both legs up and your knees soft.', 'Press your lower back into the mat and breathe out.', 'Lower both legs together in three slow counts.', 'Stop just before your back lifts, and bring them up again.'],
    watch: 'Your back decides how low you go. If it leaves the mat, stop higher.', easier: 'Bend your knees and touch the floor with one heel at a time.', harder: 'Straighten your legs, count four on the way down and pause at the lowest point.',
  },
  'split-squat': {
    name: 'Split squat', trains: 'Thighs, glutes, balance for running and landings', equipment: 'A backpack or dumbbells', difficulty: 'Moderate', eachSide: true,
    steps: ['Take one long step and stay there, with a light weight at your chest.', 'Go straight down in three counts, until the back knee is just above the floor.', 'Press the front foot down and stand up in one count.'],
    watch: 'The front heel stays down and the knee follows the toes. Stop if a knee hurts.', easier: 'Leave the weight, hold a chair and go only halfway down.', harder: 'Put the back foot on a low step and keep the weight at your chest.',
  },
  brace: {
    name: 'Pelvic tilt and deep breath', trains: 'Transverse abdominis, pelvic control', equipment: 'Mat', difficulty: 'Gentle', eachSide: false, repSeconds: 6,
    steps: ['Lie on your back with your knees bent and one hand below your navel.', 'Breathe out slowly and draw your lower belly in, as if you closed a tight zip.', 'Tilt your pelvis until your lower back meets the mat. Hold two counts and let go.'],
    watch: 'Your ribs stay down and your neck is soft. Every exercise after it begins with this.', easier: 'Only breathe and draw in, without the tilt.', harder: 'Keep the tilt while you lift one foot at a time.',
  },
  'reverse-crunch': {
    name: 'Reverse crunch', trains: 'Rectus abdominis from below, pelvic control', equipment: 'Mat', difficulty: 'Demanding', eachSide: false, repSeconds: 5,
    steps: ['Lie on your back with your knees bent above your hips and your arms beside you.', 'Breathe out and curl your tailbone off the mat, as if your pelvis rolled towards your ribs.', 'Lower one bone at a time in three counts. Stop when your knees are above your hips again.'],
    watch: 'No swing. If your legs throw you up, slow down. Your lower back never arches.', easier: 'Make it small: tilt until your tailbone is only light.', harder: 'Straighten your legs more, curl higher and take four counts to come down.',
  },
  'slow-curl': {
    name: 'Slow curl-up', trains: 'Rectus abdominis from above', equipment: 'Mat', difficulty: 'Moderate', eachSide: false, repSeconds: 6,
    steps: ['Lie on your back with your knees bent, fingertips behind your ears and elbows wide.', 'Breathe out and roll up in two counts, until your shoulder blades leave the mat.', 'Hold one count, ribs towards hips, and roll down in three.'],
    watch: 'Your hands never pull your head. Keep the space of an orange under your chin.', easier: 'Slide your hands along your thighs.', harder: 'Hold a weight on your chest and stay two counts at the top.',
  },
  'tuck-up': {
    name: 'Tuck-up', trains: 'The whole front of the abdominals, control', equipment: 'Mat', difficulty: 'Demanding', eachSide: false, repSeconds: 5,
    steps: ['Lie long, with your arms and legs just above the mat.', 'Breathe out and bring your chest and your knees together, until you balance on your sitting bones.', 'Open again in three counts, with your lower back under control all the way.'],
    watch: 'It starts from your abdominals, not from a throw of your arms. Stop the set when you need one.', easier: 'Put your feet down between repetitions.', harder: 'Keep your legs long, so you make a V.',
  },
  'side-plank-turn': {
    name: 'Side plank with rotation', trains: 'Obliques, turning the trunk with control', equipment: 'Mat', difficulty: 'Demanding', eachSide: true,
    steps: ['Make a side plank on your forearm, hips high and the other arm to the ceiling.', 'Breathe out and reach that arm under your body while your ribs turn to the floor.', 'Open again without letting your hips drop.'],
    watch: 'Your ribs turn and your hips stay high. If a shoulder hurts, stop.', easier: 'Keep your lower knee on the mat.', harder: 'Hold a light weight in the hand that moves.',
  },
  'shoulder-taps': {
    name: 'Plank shoulder taps', trains: 'Resisting rotation, deep core, shoulders', equipment: 'Mat', difficulty: 'Moderate', eachSide: true, repSeconds: 2,
    steps: ['Start in a high plank with your feet a little wider than your hips.', 'Breathe out, touch your left shoulder with your right hand and put it back.', 'Change sides. Your hips stay square to the floor the whole time.'],
    watch: 'Imagine a glass of water on your lower back. When it would spill, the set is over.', easier: 'Put your hands on a sofa, or your knees on the mat.', harder: 'Bring your feet together and hold each tap for two counts.',
  },
  'plank-drag': {
    name: 'Plank drag', trains: 'Resisting rotation against a weight', equipment: 'A backpack', difficulty: 'Demanding', eachSide: true, repSeconds: 3,
    steps: ['Start in a high plank with a light backpack on the floor, outside one hand.', 'Reach under your body with the other hand and pull it across slowly.', 'Put your hand down, find your balance and pull it back with the other one.'],
    watch: 'Only your arm moves. If your hips turn, take something out or open your feet.', easier: 'Keep your knees on the mat.', harder: 'Put more in the backpack and bring your feet closer.',
  },
  'hollow-long': {
    name: 'Hollow body hold', trains: 'Rectus and deep abdominals together, the shape for turns', equipment: 'Mat', difficulty: 'Demanding', eachSide: false,
    steps: ['Lie on your back and press your lower back into the mat.', 'Lift your head, your shoulders and both long legs, with your arms beside your legs.', 'Lower your legs only as far as your back stays down. Take short breaths.'],
    watch: 'The moment your lower back lifts, raise your legs or bend one knee.', easier: 'Bend your knees to your chest.', harder: 'Stretch your arms beside your ears.',
  },
  'bird-dog': {
    name: 'Bird dog', trains: 'Back line, balance', equipment: 'Mat', difficulty: 'Gentle', eachSide: true,
    steps: ['Kneel on all fours and find a flat back.', 'Reach one arm forward and the opposite leg back.', 'Make yourself long, hold two seconds and change.'],
    watch: 'Imagine a glass of water on your back.', easier: 'Move only the leg.', harder: 'Draw a small square with your hand before you come back.',
  },
  'leg-lift': {
    name: 'Low arabesque lift', trains: 'Glutes, posture, dance line', equipment: 'Wall or chair', difficulty: 'Moderate', eachSide: true,
    steps: ['Stand tall and hold a wall or a chair.', 'Slide one straight leg back until only the toes touch.', 'Lift it a few centimetres and lower it with control.'],
    watch: 'Keep the leg low. If your chest tips or your back pinches, it is too high.', easier: 'Leave the toes on the floor and only press.', harder: 'Pause two seconds at the top, with only one finger on the wall.',
  },
  rise: {
    name: 'Slow rises', trains: 'Calves, ankles, posture', equipment: 'None', difficulty: 'Gentle', eachSide: false,
    steps: ['Stand with your feet parallel and your arms rounded above you.', 'Rise to the balls of your feet in two counts.', 'Hold one count and lower in three.'],
    watch: 'Keep your weight between the first and second toe. Ankles do not roll out.', easier: 'Keep one hand on a wall.', harder: 'Close your eyes at the top, near a wall.',
  },
  'hip-stretch': {
    name: 'Kneeling hip stretch', trains: 'Front of the hips', equipment: 'Mat', difficulty: 'Gentle', eachSide: true,
    steps: ['Kneel on one knee, the other foot in front.', 'Tuck your tailbone under.', 'Shift forward until the front of the hip opens. Breathe.'],
    watch: 'A gentle pull, never pain. Put a cushion under your knee.', easier: 'Hold a chair beside you.', harder: 'Raise the arm of the kneeling side.',
  },
  'wrist-rocks': {
    name: 'Wrist rocks', trains: 'Wrists, shoulders', equipment: 'Mat', difficulty: 'Gentle', eachSide: false,
    steps: ['Kneel on all fours, fingers forward.', 'Rock your shoulders slowly in front of your hands.', 'Come back until the weight leaves your palms.'],
    watch: 'It prepares your hands for the floor. Stop if a wrist hurts.', easier: 'Do it with your hands on a table.', harder: 'Repeat with your fingers pointing out.',
  },
  'ankle-rocks': {
    name: 'Knee to wall', trains: 'Ankle mobility', equipment: 'Wall', difficulty: 'Gentle', eachSide: true,
    steps: ['Face a wall with one foot in front.', 'Bend the front knee until it touches the wall.', 'Keep the heel down and come back.'],
    watch: 'The heel stays on the floor and the knee follows the toes.', easier: 'Stand closer to the wall.', harder: 'Move the foot one centimetre back.',
  },
  'leg-balance': {
    name: 'Single-leg balance', trains: 'Ankle stability', equipment: 'None', difficulty: 'Gentle', eachSide: true,
    steps: ['Stand on one leg with the knee soft.', 'Spread your toes and press the floor with three points of the foot.', 'Look at one spot and stay tall.'],
    watch: 'Small wobbles are the exercise. Stand near a wall.', easier: 'Leave one finger on the wall.', harder: 'Turn your head slowly from side to side.',
  },
  'calf-raise': {
    name: 'Single-leg calf raise', trains: 'Calves, ankles', equipment: 'Wall', difficulty: 'Moderate', eachSide: true,
    steps: ['Stand on one leg with your hands on a wall.', 'Rise straight up to the ball of the foot.', 'Lower in three slow counts.'],
    watch: 'Go straight up. Stop if your Achilles hurts.', easier: 'Rise and lower on both feet.', harder: 'Stand on the edge of a step, let the heel go a little below it, and hold a weight in one hand.',
  },
  passe: {
    name: 'Passé hold', trains: 'Turnout, balance', equipment: 'None', difficulty: 'Moderate', eachSide: true,
    steps: ['Stand on one leg and bring the other foot to the side of the knee.', 'Open the lifted knee from the hip.', 'Round your arms in front and grow taller.'],
    watch: 'Both hips stay level. The turnout comes from the hip, not from the foot.', easier: 'Put the foot at the ankle.', harder: 'Finish each hold on the ball of the foot.',
  },
  spotting: {
    name: 'Spotting drill', trains: 'Turns, eye focus', equipment: 'A mark at eye level', difficulty: 'Gentle', eachSide: true,
    steps: ['Stand on two feet and choose a mark at eye level.', 'Turn your body slowly while your eyes stay on the mark.', 'When you cannot see it any more, whip your head around and find it again.'],
    watch: 'Small steps, no jump. Sit down for a moment if you feel dizzy.', easier: 'Do only a quarter turn.', harder: 'Do two turns in a row, with the same calm.',
  },
  'quarter-turns': {
    name: 'Quarter turns in passé', trains: 'Turns, control', equipment: 'Clear floor', difficulty: 'Moderate', eachSide: true,
    steps: ['Start with one foot in front and your knees soft.', 'Push down, bring the foot to the knee and turn a quarter.', 'Land with both knees soft and hold two seconds.'],
    watch: 'Stop still before the next one. Control counts, not speed.', easier: 'Keep the foot at the ankle.', harder: 'Turn a half, only when every quarter ends still.',
  },
  'hip-hinge': {
    name: 'Single-leg hinge', trains: 'Hamstrings, glutes, balance', equipment: 'A backpack or dumbbells', difficulty: 'Moderate', eachSide: true,
    steps: ['Stand on one leg with the knee soft and a light weight close to your thighs.', 'Fold from the hip in three counts while the other leg goes back.', 'Stop when your back is flat and stand up again.'],
    watch: 'Both hips point to the floor and your back stays long.', easier: 'Leave the weight and keep the back toes on the floor.', harder: 'Hold the weight only in the hand of the lifted leg, and pause at the bottom.',
  },
  hollow: {
    name: 'Tucked hollow hold', trains: 'Core shape for turns and acrobatics', equipment: 'Mat', difficulty: 'Moderate', eachSide: false,
    steps: ['Lie on your back with your knees to your chest.', 'Press your lower back down and lift your head and shoulders.', 'Reach your arms along your legs and breathe.'],
    watch: 'Stop when your lower back leaves the mat.', easier: 'Keep your head down.', harder: 'Stretch one leg and change halfway.',
  },
  pike: {
    name: 'Plank to pike', trains: 'Shoulders, core', equipment: 'Mat', difficulty: 'Moderate', eachSide: false,
    steps: ['Start in a high plank, hands under your shoulders.', 'Push the floor away and send your hips up and back.', 'Keep your head between your arms and return to the plank.'],
    watch: 'Both feet stay on the floor. It prepares your shoulders, without going upside down.', easier: 'Bend your knees in the pike.', harder: 'Count three each way, and bend your elbows a little in the pike.',
  },
  'calf-stretch': {
    name: 'Calf stretch', trains: 'Calves', equipment: 'Wall', difficulty: 'Gentle', eachSide: true,
    steps: ['Put your hands on a wall and one foot behind you.', 'Keep the back leg straight and the heel down.', 'Lean forward until the calf stretches.'],
    watch: 'A gentle pull, never pain.', easier: 'Bring the back foot closer.', harder: 'Repeat with the back knee a little bent.',
  },
} as const satisfies Record<string, ExerciseGuide>
export type ExerciseKey = keyof typeof GUIDES
export const guideOf = (key: ExerciseKey): ExerciseGuide => GUIDES[key]
