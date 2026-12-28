let context='projects', page='compare', data, trial, sample
const tabs=[['compare','Compare'],['history','Journal'],['model','Model']]
const names={projects:'Side projects',courses:'Learning resources'}
const initial={
  projects:[['Editorial toolkit',24,180,7,9],['Motion study',48,290,9,6]],
  courses:[['Guided workshop',16,200,8,9],['Self-paced course',32,65,9,6]]
}
const fields=['hours','cost','learn','use']
const max=[80,1000,10,10]
const pretty=(v,i)=>[v+' h','$'+v,v+' / 10',v+' / 10'][i]
function fresh() {
  const option=([name,hours,cost,learn,use])=>({name,hours,cost,learn,use})
  return {context,budget:350,a:option(initial[context][0]),b:option(initial[context][1]),note:''}
}
async function navigate(to, item=null){
  page=to
  trial=item
  data=await api('history/'+context)
  sample=trial?trial.pair:fresh()
  header(tabs,page,btn('New comparison',"navigate('compare')",'dark','plus'))
  if(page==='compare') draw()
  if(page==='history') historyView()
  if(page==='model') modelView()
}
function intro(title,desc,locked=false){
  return `<div class="intro"><div><h1>${title}</h1><p class="sub">${desc}</p></div>
    ${locked?`<span class="tag">${esc(names[context])} · v${trial.model_version}</span>`:`<select aria-label="Decision context" onchange="context=this.value;navigate(page)">
      ${Object.entries(names).map(([id,name])=>`<option value="${id}" ${context===id?'selected':''}>${name}</option>`).join('')}</select>`}</div>`
}
function option(key) {
  const v=sample[key]
  const letter=key.toUpperCase()
  return `<section class="box option ${key}">
    <div class="line optTitle"><span class="letter">${letter}</span>
      ${trial?`<h2>${esc(v.name)}</h2>`:`<input aria-label="Option ${letter} name" name="${key}-name" value="${esc(v.name)}" required maxlength="70">`}
      <span class="flag" id="${key}flag"></span></div>
    <div class="pad stack">${fields.map((f,i)=>`<label><span class="row spread">${data.features[i+1]}<b id="${key}${i}">${pretty(v[f],i)}</b></span>
      ${trial?`<span class="meter"><i style="width:${100*v[f]/max[i]}%"></i></span>`:
        `<input aria-label="${letter} ${data.features[i+1]}" type="range" name="${key}-${f}" min="${i===1?0:1}" max="${max[i]}" value="${v[f]}" oninput="updateValue(this,'${key}',${i})">`}</label>`).join('')}
    ${trial&&!trial.choice?btn('Choose '+letter,`respond('${letter}')`,'wide primary','check'):''}</div></section>`
}
function updateValue(element,key,i){
  sample[key][fields[i]]=+element.value
  $('#'+key+i).textContent=pretty(+element.value,i)
  budgetFlags()
}
function budgetFlags() {
  for(const k of ['a','b']) $('#'+k+'flag').textContent=sample[k].cost>sample.budget?'Over budget':''
}
function draw() {
  const answered=trial?.choice
  const title=answered?'Decision recorded':trial?'Which would you choose?':'Compare two options'
  const sub=answered?'Review the original forecast and decide whether to teach this choice.':trial?'Your forecast is locked. Choose independently to reveal it.':'Set your limits, then see how well the model knows your priorities.'
  $('#main').innerHTML=`${intro(title,sub,!!trial)}
   <form id="pair">
   <div class="row spread controls">
    <div class="row"><span class="label">Budget ceiling</span>
    ${trial?`<b>$${sample.budget}</b>`:`<label class="line money">$<input type="number" aria-label="Budget ceiling" oninput="sample.budget=+this.value;budgetFlags()" min="0" max="1000" required value="${sample.budget}"></label>`}</div>
    ${!trial?`<label class="button small">${icon('link')}Attach evidence<input type="file" hidden accept=".json" onchange="attach(this)"></label>`:
       `<small class="row">${icon('lock',14)}Locked ${date(trial.locked)}</small>`}
   </div>
   <div id="note" class="notice" ${sample.note?'':'hidden'}>${esc(sample.note)}</div>
   <div class="grid">${option('a')}${option('b')}</div>
   ${!trial?`<div class="row spread bottom"><small class="row">${icon('eye')}You’ll see the prediction after you choose.</small><button class="primary">${icon('lock')}Lock prediction ${icon('next')}</button></div>`:
     answered?reveal():`<div class="row center top">${btn('Tie',"respond('tie')",'','minus')+btn('Skip',"respond('skip')",'','next')}</div>`}
   </form>`
  budgetFlags()
  $('#pair').onsubmit=async e=>{
    e.preventDefault()
    if (trial) return
    const f=new FormData(e.target)
    for(const k of ['a','b']) sample[k].name=f.get(k+'-name')
    e.submitter.disabled=true
    try{ await navigate('compare',await api('trials',sample)) }
    finally { e.submitter.disabled=false }
  }
}
async function attach(input){
  const p=await readPacket(input,'evidence')
  sample.note=`${p.workspace} · ${p.source} · v${p.revision} · ${p.effective}\n${p.passage}`.slice(0,1600)
  $('#note').hidden=false
  $('#note').textContent=sample.note
}
async function respond(choice){
  await navigate('compare',await api(`trials/${trial.id}/answer/${choice}`,{}))
  $('#reveal').scrollIntoView({behavior:'smooth',block:'nearest'})
}
function winner(code, p=sample){
  return ['A','B'].includes(code)?esc(p[code.toLowerCase()].name):({defer:'Too close to call',none:'Neither fits',tie:'Tie',skip:'Skipped'})[code]
}
function reveal(){
  const f=trial.forecast
  const valid=['A','B'].includes(trial.choice)
  return `<section class="box pad top stack" id="reveal">
   <div class="row spread"><h2>You chose · ${winner(trial.choice)}</h2><span class="tag">${f.model} · ${f.lessons} lessons</span></div>
   <h3>Forecast · ${winner(f.prediction)}</h3>
   ${f.eligible?`<small>Signed contributions favor A when positive and B when negative. Total margin ${f.score.toFixed(2)}.</small>
   <div class="row">${f.contributions.map((v,i)=>`<span class="tag gray">${data.features[i+1]} ${v>=0?'+':''}${v.toFixed(2)}</span>`).join('')}</div>`:
   '<p>The budget ruled out at least one option. This trial cannot train the model.</p>'}
   <div class="sep"><b>Decision diary</b><p>${esc(trial.annotation||'Keep a private note about one-off circumstances. Notes never train the model.')}</p>
   ${btn(trial.annotation?'Edit note':'Add note','writeNote()','small top','file')}</div>
   <div class="row sep">${valid && f.eligible?btn(trial.taught?'Withdraw lesson':'Teach this choice','teach()',trial.taught?'':'primary',trial.taught?'undo':'check')+btn('Replay impact','impact()','','swap')+btn('Explain near miss','explainNearMiss()','','eye'):''}
   ${valid?btn('Export decision','exportTrial()','','download'):''}
   ${btn('Delete trial','removeTrial()','danger ghost','trash')}</div><div id="impact" hidden></div><div id="sensitivity" hidden></div></section>`
}
function exportTrial(){
  const selected=sample[trial.choice.toLowerCase()]
  save('choice.json',{schema:'fieldwork.choice.v1',context:names[context],selected:selected.name,
    rationale:`Selected by the reviewer. ${selected.hours} hours, $${selected.cost}. Budget $${sample.budget}.`,reference:sample.note})
}
async function removeTrial(){
  if(!confirm('Delete this comparison, including any lesson?')) return
  await api('trials/'+trial.id,undefined,'DELETE')
  navigate('history')
}
async function teach(){
  const t=await api(`trials/${trial.id}/lesson/${!trial.taught}`,{})
  await navigate('compare',t)
  notify(t.taught?'Lesson added to this context.':'Lesson withdrawn. The original decision is preserved.')
}
async function impact(){
  const report=await api(`trials/${trial.id}/impact`)
  const el=$('#impact')
  const line=r=>`${pct(r.correct,r.issued)} agreement · ${pct(r.issued,r.eligible)} coverage`
  el.hidden=false
  el.innerHTML=`<div class="notice stack"><b>Synthetic replay · without → with this lesson</b>${Object.entries(report).map(([k,[a,b]])=>`<p>${names[k]}<br>${line(a)} → ${line(b)}</p>`).join('')}<p>A fictional explorer supplies the answers. Fewer than four lessons use the same fixed rule.</p></div>`
  el.scrollIntoView({behavior:'smooth',block:'nearest'})
}
async function explainNearMiss(){
  const report=await api(`trials/${trial.id}/sensitivity`)
  const el=$('#sensitivity')
  el.hidden=false
  const labels={hours:'time',cost:'cost',learn:'learning',use:'value'}
  const items=report.moves.slice(0,4).map(m=>`<p><b>${m.option} · ${labels[m.field]}</b> ${m.from} → ${m.to} (${m.delta>0?'+':''}${m.delta}) changes <b>${winner(m.from_prediction)}</b> → <b>${winner(m.to_prediction)}</b> (margin ${m.to_score.toFixed(2)})</p>`).join('')
  el.innerHTML=`<div class="notice stack"><b>Near-miss sensitivity (read-only)</b>${items||'<p>No single legal feature change alters this forecast.</p>'}<small>${esc(report.note)}</small></div>`
  el.scrollIntoView({behavior:'smooth',block:'nearest'})
}
function stats(){
  return `<div class="stats">${[['Agreement',pct(data.correct,data.issued)],['Coverage',pct(data.issued,data.eligible)],['Deferrals',data.deferred],['Lessons',data.count]].map(([k,v])=>`<div class="box pad"><div class="kicker">${k}</div><h2>${v}</h2></div>`).join('')}</div>`
}
function historyView(){
  $('#main').innerHTML=intro('Decision journal','Open a locked comparison, inspect a forecast or withdraw a lesson.') + stats() +
    `<div class="stack top">${data.trials.map((t,i)=>`<button class="entry box wide spread" onclick="navigate('compare',data.trials[${i}])">
    <span class="stack"><b>${esc(t.pair.a.name)} · ${esc(t.pair.b.name)}</b><small>${date(t.locked)} · v${t.model_version} · ${t.choice?'Chose '+winner(t.choice,t.pair):'Waiting for your choice'}</small></span>
    <span class="tag">${t.taught?'Taught':t.choice?'Recorded':'Locked'} ${icon('next',15)}</span></button>`).join('')||'<div class="box empty"><h2>Your first decision goes here</h2><p>Lock a prediction to start your journal.</p></div>'}</div>`
}
function writeNote(){
  const id=trial.id
  modal('Decision diary',`<label>What influenced this choice?<textarea name="text" rows="5" maxlength="600">${esc(trial.annotation)}</textarea></label>
    <small>Optional. Excluded from training and exports. Clear the text to remove it.</small>`,'Save note',async form=>{
    const updated=await api('trials/'+id+'/annotation',{text:form.get('text')})
    if(trial?.id===id) await navigate('compare',updated)
  })
}

function reviewDrift(){
  const value=$('#cutoff').value
  if(!value) return notify('Choose the start of the review period.')
  const r=Preference.review(data.trials,new Date(value).getTime())
  const summary=i=>{
    const issued=r.rows.filter(row=>row.predictions[i]!=='defer')
    const correct=issued.filter(row=>row.predictions[i]===row.trial.choice)
    return `${pct(correct.length,issued.length)} agreement · ${pct(issued.length,r.rows.length)} coverage`
  }
  const rows=r.rows.filter(row=>row.predictions[0]!==row.predictions[1])
  $('#drift').innerHTML=`<p>${r.count} earlier lessons · ${r.rows.length} held-out pairs · ${r.ties} ties · ${r.skips} skips · ${r.constrained} budget cases · ${r.excluded} seen or trained</p>`+
    (!r.ready?'Teach at least four choices before the review period.':!r.rows.length?'Record a new choice after the cutoff and leave it untaught.':
    `<div class="grid"><p><b>All ${r.count}</b><br>${summary(0)}</p><p><b>Latest ${r.recent}</b><br>${summary(1)}</p></div>
      ${rows.map(({trial:t,predictions:p})=>`<div class="sep"><b>Trial #${t.id} · You chose ${winner(t.choice,t.pair)}</b>
       <div class="grid"><span>${winner(p[0],t.pair)}</span><span>${winner(p[1],t.pair)}</span></div></div>`).join('')||'No forecasts changed.'}`)
}

function modelView(){
  const now=new Date()
  const cutoff=new Date(now-now.getTimezoneOffset()*60000).toISOString().slice(0,10)+'T00:00'
  $('#main').innerHTML=intro('Your priorities','Weights are fitted separately for each decision context.')+stats()+
    `<section class="box pad stack top"><h2>Preference drift</h2>
    <p>Compare all active lessons taught before a cutoff with the latest 20. Replay later, untaught choices once per feature pair. Your journal stays unchanged.</p>
    <div class="row"><label>Review from (local time)<input type="datetime-local" id="cutoff" value="${cutoff}"></label>
    ${btn('Review drift','reviewDrift()','','swap')}</div><div class="stack" id="drift" aria-live="polite"></div></section>`+
    `<div class="box pad stack top"><h2>${data.count>=data.minimum?'Personal model':'Fixed rule'}</h2>
    <p class="muted">${data.count>=data.minimum?'Weights are refitted on the current lessons.':`Teach ${data.minimum-data.count} more choices to fit your first model.`} Positive weights favor lower time and cost, or higher quality ratings.</p>
    ${data.weights.map((w,i)=>`<div><div class="row spread"><b>${data.features[i+1]}</b><span>${w.toFixed(2)}</span></div><span class="meter"><i style="width:${Math.abs(w)/Math.max(...data.weights.map(Math.abs),.001)*100}%;background:${w<0?'#ca502f':'var(--accent)'}"></i></span></div>`).join('')}
    <small>Forecasts defer below a 0.20 absolute margin. Agreement uses issued predictions. Coverage uses feasible A/B answers. Excluded · ${data.ties} ties, ${data.skips} skips, and budget-limited pairs.</small></div>`
}
navigate('compare')
