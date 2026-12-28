let context='projects', page='compare', data, trial, sample
const tabs=[['compare','Compare'],['history','Journal'],['model','Model'],['planner','Planner']]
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
let request=0
const drafts={}
async function navigate(to,item=null){
  const id=++request
  const result=await api('history/'+context)
  if(id!==request) return
  if(item && item.pair.context!==context) return navigate('history')
  page=to
  trial=item
  data=result
  sample=trial?trial.pair:(drafts[context]??=fresh())
  header(tabs,page,btn('New comparison','resetDraft()','dark','plus'))
  if(page==='planner')planner()
  if(page==='compare') draw()
  if(page==='history') historyView()
  if(page==='model') modelView()
  if(!item || !item.choice) window.scrollTo(0,0)
}
function resetDraft(){
  if(drafts[context] && JSON.stringify(drafts[context])!==JSON.stringify(fresh()) &&
     !confirm('Replace your draft with the sample pair?')) return
  delete drafts[context]
  window.cloud?.changed()
  navigate('compare')
}
function intro(title,desc,locked=false){
  return `<div class="intro"><div><h1>${title}</h1><p class="sub">${desc}</p></div>
    ${locked?`<span class="tag">${esc(names[context])} · v${trial.model_version}</span>`:`<div class="context line">${icon('briefcase',19)}<select aria-label="Decision context" onchange="context=this.value;navigate(page)">
      ${Object.entries(names).map(([id,name])=>`<option value="${id}" ${context===id?'selected':''}>${name}</option>`).join('')}</select></div>`}</div>`
}
function option(key) {
  const v=sample[key], letter=key.toUpperCase()
  return `<section class="box option ${key}">
    <div class="optTitle">${sculpture(key)}
      <div class="row"><span class="letter">${letter}</span><span class="flag" id="${key}flag"></span></div>
      ${trial?`<h2>${esc(v.name)}</h2>`:`<label class="line titleEdit"><input aria-label="Option ${letter} name" name="${key}-name" value="${esc(v.name)}" oninput="sample.${key}.name=this.value;window.cloud?.changed()" required maxlength="70">${icon('edit',16)}</label>`}
    </div>
    <div class="pad stack">${fields.map((f,i)=>{
      const min=i===1?0:1, label=data.features[i+1], value=v[f]
      const percent=(value-min)/(max[i]-min)*100
      return `<div class="feature"><div class="row spread"><label for="${key}${i}">${label}</label>
        ${trial?`<b>${pretty(value,i)}</b>`:`<div class="number line">${i===1?'$':''}<input type="number" required aria-label="${letter} ${label} value" min="${min}" max="${max[i]}" value="${value}" oninput="sync(this,'${key}',${i})">${i===0?'h':i>1?'/ 10':''}</div>`}</div>
        ${trial?`<span class="meter"><i style="width:${percent}%"></i></span>`:
         `<input id="${key}${i}" style="--position:${percent}%" aria-label="${letter} ${label}" type="range" name="${key}-${f}" min="${min}" max="${max[i]}" value="${value}" oninput="sync(this,'${key}',${i})">`}</div>`
    }).join('')}</div></section>`
}
function sync(input,key,i){
  if(!input.validity.valid) return
  sample[key][fields[i]]=+input.value
  window.cloud?.changed()
  const range=$('#'+key+i)
  range.value=input.value
  range.style.setProperty('--position',100*(range.value-range.min)/(range.max-range.min)+'%')
  range.closest('.feature').querySelector('input[type=number]').value=input.value
  budgetFlags()
}
function swapOptions(){
  const form=$('#pair')
  if(!form.reportValidity()) return
  const first=sample.a
  sample.a=sample.b
  sample.b=first
  window.cloud?.changed()
  draw()
  $('.swapPair').focus({preventScroll:true})
}
function budgetFlags() {
  for(const k of ['a','b']) $('#'+k+'flag').textContent=sample[k].cost>sample.budget?'Over budget':''
}
function draw() {
  const answered=trial?.choice
  const title=answered?'Decision recorded':trial?'Which would you choose?':'Compare options'
  const sub=answered?'Review the original forecast and decide whether to teach this choice.':trial?'Your forecast is locked. Choose independently to reveal it.':'Adjust each option, then lock a forecast before you choose.'
  $('#main').innerHTML=`${intro(title,sub,!!trial)}
   <form id="pair">
   <div class="row spread controls">
    <div class="row">${icon('wallet',18)}<span class="label">Budget ceiling</span>
    ${trial?`<b>$${sample.budget}</b>`:`<label class="line money">$<input type="number" aria-label="Budget ceiling" oninput="if(this.validity.valid){sample.budget=+this.value;budgetFlags();window.cloud?.changed()}" min="0" max="1000" required value="${sample.budget}"></label>`}</div>
    ${!trial?`<label class="button small attach">${icon('clip')}Attach evidence<input aria-label="Attach evidence" type="file" accept=".json" onchange="attach(this)"></label>`:
       `<small class="row">${icon('lock',14)}Locked ${date(trial.locked)}</small>`}
   </div>
   <div id="note" class="notice" ${sample.note?'':'hidden'}>${esc(sample.note)}</div>
   <div class="grid pairGrid">${option('a')}${!trial?'<button class="swapPair square" type="button" onclick="swapOptions()" title="Swap options" aria-label="Swap options">'+icon('swap',19)+'</button>':''}${option('b')}</div>
   ${!trial?`<div class="row spread bottom"><small class="row">${icon('eye')}Your prediction stays hidden until you choose.</small><button class="primary">${icon('lock')}Lock prediction ${icon('next')}</button></div>`:
     answered?reveal():`<div class="row center top choices">${btn('Choose A',"respond('A')",'pickA')+btn('Choose B',"respond('B')",'pickB')+btn('Tie',"respond('tie')",'','minus')+btn('Skip',"respond('skip')",'','next')}</div>`}
   </form>`
  budgetFlags()
  $('#pair').onsubmit=async e=>{
    e.preventDefault()
    if (trial) return
    const f=new FormData(e.target)
    for(const k of ['a','b']) sample[k].name=f.get(k+'-name')
    e.submitter.disabled=true
    const id=request, scope=context
    try{
      const locked=await api('trials',sample)
      delete drafts[scope]
      window.cloud?.changed()
      if(id===request) await navigate('compare',locked)
    }
    finally { e.submitter.disabled=false }
  }
}
async function attach(input){
  const id=request
  if(!input.files.length) return
  const p=await readPacket(input,'evidence')
  if(id!==request) return
  if(!['workspace','source','effective','passage'].every(k=>typeof p[k]==='string') || !Number.isInteger(p.revision))
    throw Error('Choose an exported BriefShelf passage.')
  sample.note=`${p.workspace} · ${p.source} · v${p.revision} · ${p.effective}\n${p.passage}`.slice(0,1600)
  $('#note').hidden=false
  $('#note').textContent=sample.note
  window.cloud?.changed()
}
async function respond(choice){
  const id=request
  const updated=await api(`trials/${trial.id}/answer/${choice}`,{})
  if(id!==request) return
  await navigate('compare',updated)
  $('#reveal')?.scrollIntoView({behavior:'smooth',block:'nearest'})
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
   <div class="contributions">${f.contributions.map((v,i)=>{
      const size=50*Math.abs(v)/Math.max(.001,...f.contributions.map(Math.abs))
      return `<div><span>${data.features[i+1]}</span><div class="axis"><i class="${v>=0?'a':'b'}" style="width:${size}%;left:${v>=0?50-size:50}%"></i></div>
        <strong>${v>0?'A +':v<0?'B −':''}${Math.abs(v).toFixed(2)}</strong></div>`
   }).join('')}</div>`:
   '<p>The budget ruled out at least one option. This trial cannot train the model.</p>'}
   <div class="sep"><b>Decision diary</b><p>${esc(trial.annotation||'Keep a note about one-off circumstances. Notes never train the model.')}</p>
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
  const id=request
  if(!confirm('Delete this comparison, including any lesson?')) return
  await api('trials/'+trial.id,undefined,'DELETE')
  if(id===request) navigate('history')
}
async function teach(){
  const id=request
  const t=await api(`trials/${trial.id}/lesson/${!trial.taught}`,{})
  if(id!==request) return
  await navigate('compare',t)
  notify(t.taught?'Lesson added to this context.':'Lesson withdrawn. The original decision is preserved.')
}
async function impact(){
  const id=request
  const report=await api(`trials/${trial.id}/impact`)
  if(id!==request) return
  const el=$('#impact')
  $('#toast').hidden=true
  const cell=r=>`<td>${pct(r.correct,r.issued)}<small>${pct(r.issued,r.eligible)} coverage</small></td>`
  el.hidden=false
  el.innerHTML=`<section class="sep stack"><h3>Synthetic replay</h3>
    <table><thead><tr><th>Agreement</th><th>Without lesson</th><th>With lesson</th></tr></thead>
    <tbody>${Object.entries(report).map(([k,[a,b]])=>`<tr><th>${names[k]}</th>${cell(a)}${cell(b)}</tr>`).join('')}</tbody></table>
    <small>Same held-out choices from a fictional explorer. Both runs use the fixed rule until they have four lessons.</small></section>`
  el.scrollIntoView({behavior:'smooth',block:'nearest'})
}
async function explainNearMiss(){
  const id=request
  const report=await api(`trials/${trial.id}/sensitivity`)
  if(id!==request) return
  $('#toast').hidden=true
  const el=$('#sensitivity')
  el.hidden=false
  const labels={hours:'time',cost:'cost',learn:'learning',use:'value'}
  const items=report.moves.slice(0,4).map(m=>`<p><b>${m.option} · ${labels[m.field]}</b> ${m.from} → ${m.to} (${m.delta>0?'+':''}${m.delta}) changes <b>${winner(m.from_prediction)}</b> → <b>${winner(m.to_prediction)}</b> (margin ${m.to_score.toFixed(2)})</p>`).join('')
  el.innerHTML=`<div class="notice stack"><b>Near-miss sensitivity</b>${report.model_version_matches?'':'<p>Lessons changed since this forecast. This analysis uses the current model.</p>'}${items||'<p>No single legal feature change alters this forecast.</p>'}<small>${esc(report.note)}</small></div>`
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
    <small>${window.cloud?'Visible to your workspace. ':''}Excluded from training and decision exports. Clear the text to remove it.</small>`,'Save note',async form=>{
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
const initialPage=location.hash==='#planner'?'planner':'compare'
if(window.cloud){
  window.cloud.register({
    ...window.demoApi.workspace,
    async refresh(){
      // Keep the active tab and context local. A deleted trial cannot stay open.
      const current=data?page:initialPage
      const active=trial?.id
      if(!active)return navigate(current)
      const id=++request
      const history=await api('history/'+context)
      if(id!==request)return
      const updated=history.trials.find(t=>t.id===active)
      if($('#dialogForm')&&trial?.annotation!==updated?.annotation){
        $('#dialogForm').closest('dialog').close()
        notify('The shared decision changed. Check the latest journal entry.')
      }
      return updated?navigate(current,updated):navigate('history')
    }
  })
}else navigate(initialPage)
