#!/usr/bin/env node
const [op,...r]=process.argv.slice(2);let a=r[0];if(a?.startsWith('@'))a=require('fs').readFileSync(a.slice(1),'utf8');else if(['mouse','size'].includes(op))a=JSON.parse(a);
require('http').request({port:9911,method:'POST'},x=>x.pipe(process.stdout).on?.('end',()=>{})).on('error',e=>console.log(String(e))).end(JSON.stringify({op,a}));
