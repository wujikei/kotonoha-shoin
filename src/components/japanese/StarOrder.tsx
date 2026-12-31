import { useState } from 'react';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripHorizontal, RotateCcw } from 'lucide-react';
import { shuffle } from '../../lib/quiz';
import type { JLPTQuestion } from '../../types';

function Piece({ id, text, position, checked, selected, pick }: {
  id: string; text: string; position: number; checked?: boolean; selected:boolean; pick: () => void;
}) {
  const {attributes,listeners,setNodeRef,transform,transition,isDragging} = useSortable({ id,disabled:checked !== undefined });
  return <div className={'star-piece' + (selected ? ' selected' : '') + (checked === false ? ' missed' : '')}
    ref={setNodeRef} style={{transform:CSS.Transform.toString(transform),transition,zIndex:isDragging?2:1}}>
    <button className="piece-handle" type="button" {...attributes} {...listeners}
      disabled={checked !== undefined} aria-label={'拖动 ' + text} title="拖动调整顺序">
      <GripHorizontal /><span>{position === 2 ? '★' : position+1}</span>
    </button>
    <button type="button" className="piece-text" lang="ja" aria-pressed={selected} disabled={checked !== undefined} onClick={pick}>{text}</button>
  </div>;
}

export default function StarOrder({ item, submit, locked }: { item: JLPTQuestion; submit: (ok: boolean) => void; locked: boolean }) {
  const answer = item.starCorrectOrder!;
  const [initial] = useState(() => {
    const order = shuffle(answer);
    return order.every((id,i) => id===answer[i]) ? arrayMove(order,0,2) : order;
  });
  const [order,change] = useState(initial);
  const [selected,select] = useState('');
  const sensors = useSensors(useSensor(PointerSensor,{activationConstraint:{distance:5}}),
    useSensor(KeyboardSensor,{coordinateGetter:sortableKeyboardCoordinates}));
  const body = (id:string) => item.starFragments!.find(part=>part.id===id)!.text;
  function swap(id: string) {
    if (!selected || selected === id) return select(selected ? '' : id);
    change(order.map(key=>key===id ? selected : key===selected ? id : key));
    select('');
  }
  return <div className="star-task">
    <p className="exam-prompt" lang="ja">{item.starBefore}<span> ＿ ＿ ★ ＿ </span>{item.starAfter}</p>
    <p className="text-caption">按顺序排好四个词。点两个词交换位置，也可以拖动上边的把手。</p>
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({ active,over }) => {
      if (over && active.id !== over.id && !locked) {
        change(arrayMove(order, order.indexOf(String(active.id)), order.indexOf(String(over.id))));
        select('');
      }
    }}>
      <SortableContext items={order} strategy={rectSortingStrategy}>
        <div className="star-pieces">{order.map((id,i) =>
          <Piece key={id} id={id} text={body(id)} selected={selected===id} pick={()=>swap(id)} position={i}
            checked={locked ? answer[i]===id : undefined}/>)}</div>
      </SortableContext>
    </DndContext>
    <p className="star-line" lang="ja" aria-live="polite">
      {item.starBefore}{(locked?answer:order).map((id,i)=><span key={id} className={i===2?'star-word':''}>{body(id)}</span>)}{item.starAfter}
    </p>
    {!locked && <div className="button-row">
      <button className="button-outline" onClick={()=>{change(initial);select('');}}><RotateCcw />复原</button>
      <button className="primary-action" onClick={()=>{select('');submit(order.every((id,i)=>answer[i]===id));}}>核对语序</button>
    </div>}
  </div>;
}
