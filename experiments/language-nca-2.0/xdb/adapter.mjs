// XDB receives a private copy of the reviewed selections, never a conversation command.
// The host stores the returned image only after the entire batch passes readback.
import {XDBService} from 'softn-xdb';
const PREFIX='lnca20-reading', FORMAT='reading-2.0-xdb-v1', PAGE=64;
const collection=seq=>'reviews-'+Math.floor((seq-1)/PAGE);
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const word=x=>typeof x==='string'&&x.trim().length>0;
const positive=x=>Number.isSafeInteger(x)&&x>=1;
const span=x=>Array.isArray(x)&&x.length===2&&x.every(Number.isSafeInteger)&&0<=x[0]&&x[0]<x[1];
const same=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
function ensure(condition,message){if(!condition)throw new Error(message);}
function provenance(row){
  const src=row.source;
  ensure(row.approved===true&&row.status==='asserted'&&word(row.docId)&&word(row.documentKey)&&
    positive(row.revision)&&positive(row.seq)&&word(row.factId)&&word(row.subject)&&word(row.subjectId)&&
    word(row.relation)&&word(row.value)&&word(row.quote)&&word(row.speaker)&&word(row.modality),
    'Invalid reviewed event');
  const bounds=src?.span;
  ensure(span(bounds)&&positive(src.sentence)&&bounds[1]-bounds[0]===[...row.quote].length,
    'Invalid reviewed sentence');
  for(const s of [row.subjectSpan,row.objectSpan])
    ensure(span(s)&&s[0]>=bounds[0]&&s[1]<=bounds[1],'Invalid reviewed source span');
  const id=JSON.parse(row.documentKey);
  ensure(Array.isArray(id)&&id.length===3&&id[0]===row.docId&&id[1]===row.revision&&word(id[2]),
    'Invalid document identity');
}
function select(doc,request){
  ensure(request?.type==='approve'&&request.confirmed===true,'Explicit review and confirmation required');
  ensure(word(doc?.id)&&positive(doc.revision)&&word(doc.text)&&Array.isArray(doc.facts)&&
    doc.version==='reading-2.0'&&doc.id===request.docId&&doc.revision===request.revision,
    'Review the current passage revision');
  const ids=request.selected;
  ensure(Array.isArray(ids)&&ids.length&&ids.every(word)&&ids.length===new Set(ids).size,
    'Choose each fact once');
  ensure(typeof Reader20!=='undefined','Reader unavailable for evidence verification');
  const current=Reader20.read(doc.text,{id:doc.id,revision:doc.revision});
  ensure(current.key===doc.key,'The passage changed. Review it again.');
  const points=[...doc.text];
  return ids.map(id=>{
    const matches=doc.facts.filter(f=>f.id===id);
    const fact=current.facts.find(f=>f.id===id);
    ensure(matches.length===1&&fact,'Unknown or duplicate selected fact');
    const selected=matches[0];
    ensure(fact.status==='asserted'&&!fact.negation&&!fact.supersededBy&&
      !['reported','possible','conditional','hypothetical'].includes(fact.modality),
      'Only current, asserted facts are eligible for saving');
    for(const key of ['documentId','revision','subject','subjectName','object','relation','value',
        'status','negation','speaker','time','modality','interval','source','subjectSpan','objectSpan',
        'supersededBy','supersedes','wording'])
      ensure(same(selected[key],fact[key]),'The selected evidence changed. Review it again.');
    const quote=points.slice(...fact.source.span).join('');
    ensure(quote===fact.wording,'The source no longer supports this selection');
    return {docId:doc.id,revision:doc.revision,documentKey:doc.key,factId:id,approved:true,
      subject:fact.subjectName,subjectId:fact.subject,relation:fact.relation,value:fact.value,
      source:fact.source,subjectSpan:fact.subjectSpan,objectSpan:fact.objectSpan,quote,
      speaker:fact.speaker,status:fact.status,modality:fact.modality,time:fact.time??null,
      interval:fact.interval??null,supersedes:fact.supersedes??null};
  });
}
function scan(db,items,count){
  ensure(items.size===Math.ceil(count/PAGE),'Unexpected XDB namespace or page count');
  const events=[],latest=new Map(),seen=new Set();
  for(let first=1;first<=count;first+=PAGE){
    const name=collection(first);
    ensure(typeof items.get(PREFIX+':'+name)==='string','Missing XDB page');
    const rows=db.getAllRaw(name);
    ensure(rows.length===Math.min(PAGE,count-first+1),'Damaged XDB page');
    for(const row of rows){
      const next=events.length+1,r=row.data;
      ensure(row.id==='review-'+next&&row.collection===name&&!row.deleted&&
        row.created_at===row.updated_at&&Number.isFinite(Date.parse(row.created_at))&&
        object(r)&&r.seq===next,'Invalid XDB review sequence');
      provenance(r);
      const previous=latest.get(r.docId);
      ensure(!previous||previous.revision<r.revision||previous.documentKey===r.documentKey,
        'An earlier or conflicting revision cannot overwrite a later review');
      const key=JSON.stringify([r.documentKey,r.factId]);
      ensure(!seen.has(key),'Fact already approved in this revision');
      seen.add(key);latest.set(r.docId,r);events.push(r);
    }
  }
  const status=db.getStorageStatus();
  ensure(status.state==='ready'&&!status.pendingWrites&&!status.issues.length,'XDB failed to validate the review');
  return events;
}
async function transaction(image,pending){
  ensure(image===null||word(image),'Invalid saved image');
  const input=image===null?{format:FORMAT,count:0,items:{}}:JSON.parse(image);
  ensure(object(input)&&input.format===FORMAT&&(input.count===0||positive(input.count))&&
    object(input.items)&&Object.keys(input).length===3,'Unrecognised XDB image');
  const items=new Map(Object.entries(input.items));
  const storage={get length(){return items.size;},key:i=>[...items.keys()][i]??null,
    getItem:key=>items.get(key)??null,setItem:(key,data)=>items.set(key,data),removeItem:key=>items.delete(key)};
  const db=new XDBService(storage,PREFIX,'reading20',{backend:'storage'});
  try{
    await db.isReady;
    let events=scan(db,items,input.count);
    if(!pending.length)return {image,events};
    const additions=pending.map((r,i)=>({...r,seq:input.count+i+1}));
    for(const row of additions){
      provenance(row);
      db.create(collection(row.seq),row,{id:'review-'+row.seq});
    }
    const expected=events.concat(additions);
    events=scan(db,items,expected.length);
    ensure(same(events,expected),'XDB readback differs from approved selections');
    const encoded=JSON.stringify({format:FORMAT,count:events.length,items:Object.fromEntries(items)});
    return {image:encoded,events};
  }finally{db.destroy();}
}
export async function apply(doc,request){
  const selections=select(doc,request);
  return transaction(request.image,selections);
}
export async function reopen(image){return transaction(image,[]);}
