// Run with node test_match.cjs. No browser or network connection required.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const memory=new Map();
const context=vm.createContext({
  document:{addEventListener(){}}, REGION:'jp',
  localStorage:{getItem:key=>memory.get(key),setItem:(k,v)=>memory.set(k,v),removeItem:key=>memory.delete(key)}
});
for (const file of ['data.js','refresh-status.js','google-reviews.js','match.js','fit.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname,file),'utf8'),context,{filename:file});
}
const {assessFit,assessRequirements,orderedFor,separateDeepMind,saveChecks,summarizeChecks,JOBS,REFRESH} =
  vm.runInContext('({assessFit,assessRequirements,orderedFor,separateDeepMind,saveChecks,summarizeChecks,JOBS,REFRESH})',context);
const degree="Bachelor’s degree or equivalent practical experience.";
const job={id:'test-1',company:'google',title:'Product Manager, Google Maps',must:['学士号'],experience:'Mid',
  googleRole:{minimum:[degree,'5 years of experience in product management.','Experience with indexing.',degree],
              preferred:['Experience with user research.']}};
assert.equal(assessFit(job).score,100);
assert.ok(assessFit({...job,title:'Technical Program Manager, Maps'}).score<100);
assert.ok(assessFit({...job,company:'meta'}).score<100);
const checks=assessRequirements(job);
assert.equal(checks.must.rate,33);
assert.equal(checks.must.total,3);
assert.equal(checks.must.missing,1);
assert.equal(checks.must.unknown,1);
assert.equal(checks.plus.total,1);
checks.must.rows.forEach(r=>{r.manual='yes';r.state='yes'});
assert.ok(saveChecks(job));
assert.equal(assessRequirements({...job}).must.rate,100);
assert.equal(assessFit(job).score,100);
const revised={...job,googleRole:{minimum:['Experience with a new topic.',degree]}};
assert.equal(assessRequirements(revised).must.rate,50);
assert.equal(assessRequirements(revised).must.rows[0].manual,'');
assert.equal(assessRequirements({...job,id:'test-2'}).must.rate,33);
assert.equal(assessRequirements({must:[],plus:['One preferred item.']}).must.rate,null);
assert.equal(assessRequirements({must:['One thing'],criteria:{must:'One thing\nAnother thing',plus:'Another thing'}}).must.total,2);
assert.equal(assessRequirements({company:'google',googleRole:{minimum:[degree]},elig:'制限あり。詳細は公式で確認。'}).must.total,2);
assert.equal(summarizeChecks([{state:'unknown'}]).rate,0);
const stored={id:'test-3',company:'google',team:'DeepMind',title:'Research Engineer'};
const outside={id:'test-4',company:'google',team:'Google',title:'Partner, DeepMind'};
const status={google:{state:'ok'},days:[{companies:{google:{added:[stored,outside],closed:[{title:'Scientist, DeepMind'}]}}}]};
separateDeepMind([stored,outside],status);
assert.equal(stored.company,'deepmind');
assert.equal(outside.company,'google');
assert.equal(status.google.added,1);
assert.equal(status.deepmind.added,1);
assert.equal(status.deepmind.closed,1);
const googleBefore=JOBS.filter(j=>j.company==='google').length;
const total=JOBS.length;
separateDeepMind(JOBS,REFRESH);
assert.equal(JOBS.length,total);
assert.equal(new Set(JOBS.map(j=>j.id)).size,total);
assert.equal(JOBS.filter(j=>['google','deepmind'].includes(j.company)).length,googleBefore);
for (const j of JOBS) {
  const {score}=assessFit(j), {must}=assessRequirements(j);
  assert.ok(Number.isInteger(score) && score>=0 && score<=100);
  assert.equal(must.met+must.unknown+must.missing,must.total);
  assert.ok(must.total ? must.rate>=0 && must.rate<=100 : must.rate===null);
}
const ranked=orderedFor(JOBS,'requirements');
for(let i=1;i<ranked.length;i++) assert.ok((assessRequirements(ranked[i-1]).must.rate??-1)>=(assessRequirements(ranked[i]).must.rate??-1));
console.log('Passed scoring, edits, revisions, ordering and organization checks on',total,'listings');
