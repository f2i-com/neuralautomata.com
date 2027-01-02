'use strict';
require('../chat/context-weights.js');require('../chat/context.js');
const assert=require('node:assert/strict');
const rows=require('../meaning/reference.json');
for(const {text,tokens,embedding} of rows){
 const t=performance.now(),x=ChatContext.encode(text);
 assert.deepEqual(x.tokens,tokens);
 const cos=ChatContext.dot(embedding,x.vector);
 console.log(cos.toFixed(5),Math.round(performance.now()-t)+' ms',text);
 assert.ok(cos>.98);
}
