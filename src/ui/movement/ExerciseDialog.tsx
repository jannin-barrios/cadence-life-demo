import { guideOf, type ExerciseKey } from '../../domain/workout/library'
import { prescribe, TEMPLATES, type TemplateKey } from '../../domain/workout/workout'
import { useSheet } from '../useSheet'
import { Figure } from './Figure'
import { describeDose } from './words'

/** One page of the library. */
export function ExerciseDialog({ exercise, onClose }: { exercise: ExerciseKey; onClose: () => void }) {
  const { sheet, leave } = useSheet(onClose)
  const guide = guideOf(exercise)
  const uses = (Object.keys(TEMPLATES) as TemplateKey[]).flatMap((key) => prescribe(key, 0).items.filter((i) => i.exercise === exercise).map((item) => ({ key, item })))
  return (
    <dialog {...sheet}>
      <div className="sheet">
        <h2 id="dialog-title">{guide.name}</h2>
        <div className="sheet-fields stack exercise-page">
          <Figure of={exercise} />
          <dl className="workout-facts">
            <div><dt>Trains</dt><dd>{guide.trains}</dd></div>
            <div><dt>You need</dt><dd>{guide.equipment}</dd></div>
            <div><dt>Level</dt><dd>{guide.difficulty}</dd></div>
          </dl>
          <ol className="how">{guide.steps.map((step) => <li key={step}>{step}</li>)}</ol>
          <p><strong>Watch</strong> {guide.watch}</p>
          <p><strong>Easier</strong> {guide.easier}</p>
          <p><strong>Harder</strong> {guide.harder}</p>
          {uses.map(({ key, item }) => <p key={key} className="hint">In {TEMPLATES[key].name}: {describeDose(item)} to begin with.</p>)}
        </div>
        <div className="row end sheet-actions"><button className="light" onClick={() => void leave()}>Close</button></div>
      </div>
    </dialog>
  )
}
