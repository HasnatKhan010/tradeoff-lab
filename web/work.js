// Cost and effort are constraints. Only the user's ratings contribute to utility.
const plans=new Map()
function planner(){
  if(!plans.has(context)){
    const rows=[sample.a,sample.b].map(r=>[r.name,r.cost,r.hours,r.learn,r.use,5])
    plans.set(context,{title:names[context],budget:sample.budget,hours:80,
      criteria:['Learning','Practical value','Confidence'],weights:[3,5,2],rows})
  }
  const p=plans.get(context)
  const input=(key,value,label,max)=>`<input aria-label="${esc(label)}" data-path="${key}" value="${esc(value)}" required
    ${max?'type="number" min="0" step="any" max="'+max+'"':'maxlength="100"'}>`
  const field=(key,name)=>'<label>'+name+input(key,p[key],name,1e9)+'</label>'
  const render=()=>{
    $('#main').innerHTML=intro('Compare a shortlist','Set limits first. Rate each option from 0 to 10, where higher is better.')+`
    <section class="work"><div class="sheet">
    <div class="limits"><label>Decision${input('title',p.title,'Decision')}</label>${field('budget','Maximum cost')}${field('hours','Maximum hours')}</div>
    <div class="priorities">${p.criteria.map((c,i)=>`<div><label>Criterion ${i+1}${input('criteria.'+i,c,'Criterion '+(i+1))}</label>
    <label>Weight${input('weights.'+i,p.weights[i],'Weight '+(i+1),100)}</label></div>`).join('')}</div>
    <p class="hint">Use one currency throughout. Weights range from 0 to 100. A zero weight ignores that criterion.</p>
    <div id="candidates">${p.rows.map((r,i)=>`<div class="candidate">${r.map((v,j)=>`<label><span>${esc(['Option','Cost','Hours',...p.criteria][j])}</span>
    ${input('rows.'+i+'.'+j,v,['Option','Cost','Hours','Rating 1','Rating 2','Rating 3'][j]+' row '+(i+1),j===0?0:j<3?1e9:10)}</label>`).join('')}
    <button aria-label="Remove row ${i+1}" ${p.rows.length<=2?'disabled':''}>×</button></div>`).join('')}</div>
    <div class="toolshelf"><button id="more" ${p.rows.length>=30?'disabled':''}>+ Add option</button><small>Up to 30 options</small>
    <label class="button upload">Open plan<input type="file" accept=".json"></label><button id="store">Save plan</button></div></div>
    <div class="sheet" id="ranking" aria-live="polite"></div></section>`
    document.querySelectorAll('.candidate button').forEach((el,i)=>el.onclick=()=>{p.rows.splice(i,1);window.cloud?.changed();render()})
    $('#more').onclick=()=>{p.rows.push(['',0,0,5,5,5]);window.cloud?.changed();render();$('.candidate:last-child input').focus()}
    document.querySelectorAll('[data-path]').forEach(el=>el.oninput=()=>{
      const keys=el.dataset.path.split('.'),last=keys.pop()
      keys.reduce((obj,k)=>obj[k],p)[last]=el.type==='number'?(el.value===''?'':el.valueAsNumber):el.value
      window.cloud?.changed()
      if(el.dataset.path.startsWith('criteria'))document.querySelectorAll('.candidate').forEach(row=>{
        row.querySelectorAll('span')[+last+3].textContent=el.value
      })
      rank()
    })
    $('#store').onclick=()=>save('plan.json',{schema:'plan.v1',plan:p})
    $('.upload input').onchange=async e=>{
      const file=e.target.files[0]
      if(!file)return
      try{
        if(file.size>50000)throw Error()
        const {schema,plan}=JSON.parse(await file.text())
        if(schema!=='plan.v1'||!valid(plan))throw Error()
        if($('.work')&&$('.work').contains(e.target)&&confirm('Replace this plan with the file?')){
          plans.set(context,plan)
          window.cloud?.changed()
          planner()
        }
      }catch{notify('Choose a valid saved plan.')}
    }
    rank()
  }
  const valid=q=>{
    const name=s=>typeof s==='string'&&s.trim()&&s.length<=100
    const num=(v,max=1e9)=>Number.isFinite(v)&&v>=0&&v<=max
    return name(q.title)&&num(q.budget)&&num(q.hours)&&Array.isArray(q.criteria)&&q.criteria.length===3&&
      q.criteria.every(name)&&Array.isArray(q.weights)&&q.weights.length===3&&q.weights.every(v=>num(v,100))&&q.weights.some(Boolean)&&
      Array.isArray(q.rows)&&q.rows.length>=2&&q.rows.length<=30&&q.rows.every(r=>Array.isArray(r)&&r.length===6&&
      name(r[0])&&num(r[1])&&num(r[2])&&r.slice(3).every(v=>num(v,10)))&&new Set(q.rows.map(r=>r[0].trim().toLowerCase())).size===q.rows.length
  }
  function rank(){
    const panel=$('#ranking')
    $('#store').disabled=!valid(p)
    if(!valid(p)){
      panel.textContent='Use distinct option names, complete all fields, and give at least one criterion a positive weight. Check limits and ratings.'
      return
    }
    const score=(r,w)=>w.reduce((a,v,j)=>a+r[j+3]*v,0)/w.reduce((a,v)=>a+v,0)
    const fit=p.rows.filter(r=>r[1]<=p.budget&&r[2]<=p.hours)
    const sorted=w=>[...fit].sort((a,b)=>score(b,w)-score(a,w))
    const order=sorted(p.weights)
    const winners=w=>{
      if(!fit.length)return []
      const best=score(sorted(w)[0],w)
      return fit.filter(r=>Math.abs(score(r,w)-best)<1e-8).map(r=>r[0]).sort()
    }
    const lead=winners(p.weights)
    const swings=p.criteria.flatMap((c,i)=>{
      const w=p.weights.map((v,j)=>i===j?v*2:v)
      const next=winners(w)
      return JSON.stringify(next)===JSON.stringify(lead)?[]:[c+' doubled → '+next.join(' / ')]
    })
    const excluded=p.rows.filter(r=>!fit.includes(r)).map(r=>r[0]+' · '+[r[1]>p.budget?'over budget':null,r[2]>p.hours?'over time':null].filter(Boolean).join(' and '))
    panel.innerHTML=`<h2>${lead.length?esc(lead.join(' / '))+(lead.length>1?' tie for first':' leads'):'No option meets both limits'}</h2>
      <p class="hint">Weighted average out of 10 · ${fit.length} eligible</p>
      ${order.map(r=>`<div class="scoreline"><strong>${esc(r[0])}</strong><meter min="0" max="10" value="${score(r,p.weights)}"></meter>
      <b>${score(r,p.weights).toFixed(2)}</b><button class="small">Choose</button></div>`).join('')}
      ${excluded.map(x=>'<p>'+esc(x)+'</p>').join('')}
      ${fit.length>1?'<h3>What could change first place?</h3><p>'+esc(swings.join(' · ')||'Doubling any one weight leaves first place unchanged.')+'</p>':''}
      <p class="hint">Choose exports a decision for Design Pick. ${window.cloud?'Your team shares this plan. Save plan downloads a separate copy.':'Save the plan to edit it after reloading.'}</p>`
    panel.querySelectorAll('button').forEach((el,i)=>el.onclick=()=>{
      const r=order[i]
      save('choice.json',{schema:'fieldwork.choice.v1',context:p.title,selected:r[0],
        rationale:'Cost '+r[1]+' of '+p.budget+', '+r[2]+' of '+p.hours+' hours. Weighted score '+score(r,p.weights).toFixed(2)+'/10.',
        reference:p.criteria.map((c,j)=>c+' '+r[j+3]+'/10 (weight '+p.weights[j]+')').join(', ')})
    })
  }
  render()
}
