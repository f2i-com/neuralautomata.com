(function(root){
'use strict';
async function create(reader,options={}){
 const store=await BookStore.create(options);
 const query=BookQuery.create(reader,options);
 let operation=null;
 async function dispatch(m,progress=()=>{}){
  if(m.type==='cancel'){store.cancel();return {cancelled:true}}
  if(m.type==='askBook'||m.type==='characters'){
   const book=await store.get(m.bookId,m.revision);
   if(!book||book.revision!==m.revision)throw Object.assign(Error('Unknown edition or stale revision'),{code:'STALE'});
   const limit=m.limit??book.committed;
   if(!Number.isInteger(limit)||limit<=0||limit>book.committed)throw Object.assign(Error('Select a committed chapter.'),{code:'LIMIT'});
   const result=m.type==='characters'?query.characters(book,{...m,limit}):await query.ask(book,{...m,limit});
   return {...result,bookId:m.bookId,revision:m.revision,limit};
  }
  const changing=['importBook','resumeBook','reviseBook','deleteBook','annotate'].includes(m.type);
  if(changing){
   if(operation)throw Object.assign(Error('The bookshelf is busy. Wait or cancel the import.'),{code:'BUSY'});
   operation=m.type;query.clear();
  }
  try{return await store.dispatch(m,progress)}
  finally{if(changing){operation=null;query.clear()}}
 }
 return {dispatch,store,query};
}
root.BookSession={create};
if(typeof module==='undefined'){
 const app=create(async()=>{const d=createDispatch();await d({type:'init'});return d});
 root.onmessage=async({data:m})=>{
  const {id,session}=m,send=payload=>root.postMessage({id,session,...payload});
  try{
   const a=await app,result=await a.dispatch(m,progress=>send({type:'progress',progress}));
   send({type:'result',result});
  }catch(e){send({type:'error',code:e.code||'BOOK',message:e.message})}
 };
}
})(globalThis);
