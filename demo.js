// Browser adapter. Journal views omit forecasts until the first answer.
window.demoApi = (() => {
  const {fit,predict,minimum,margin}=Preference
  let next=1
  let rows=[], versions={projects:0,courses:0}
  const inContext=key=>rows.filter(t=>t.pair.context===key)
  const lessons=(key,omit)=>inContext(key).filter(t=>t.taught && t.id!==omit)
  const eligible=t=>['A','B'].includes(t.choice) && t.forecast.eligible
  function show(row) {
    const copy=structuredClone(row)
    if(!copy.choice) delete copy.forecast
    return copy
  }
  function metrics(items) {
    const valid=items.filter(eligible)
    const calls=valid.filter(t=>t.forecast.prediction!=='defer')
    return {eligible:valid.length,issued:calls.length,deferred:valid.length-calls.length,
      correct:calls.filter(t=>t.choice===t.forecast.prediction).length,
      ties:items.filter(t=>t.choice==='tie').length,skips:items.filter(t=>t.choice==='skip').length}
  }
  function replay(row) {
    return Object.fromEntries(Object.keys(versions).map(key=>{
      const base=lessons(key,row.id)
      const score=items=>{
        const w=fit(items)
        return metrics(fixtures.replay[key].map(t=>({...t,forecast:predict(t.pair,w)})))
      }
      return [key,[score(base),score(key===row.context?[...base,row]:base)]]
    }))
  }
  function sensitivity(row) {
    const pair=row.pair,w=fit(lessons(row.context)),current=predict(pair,w).prediction,moves=[]
    for (const side of ['a','b']) {
      for(const [field,low,high] of [['hours',1,80],['cost',0,pair.budget],['learn',1,10],['use',1,10]]) {
        const from=pair[side][field]
        nearest: for(let d=1;d<=high-low;d++) {
          for(const to of [from-d,from+d]) {
            if(to<low||to>high) continue
            const alt=predict({...pair,[side]:{...pair[side],[field]:to}},w)
            if(alt.prediction!==current) {
              moves.push({option:side.toUpperCase(),field,from,to,delta:to-from,
                from_prediction:current,to_prediction:alt.prediction,to_score:alt.score,
                relative_change:d/(high-low)})
              break nearest
            }
          }
        }
      }
    }
    moves.sort((a,b)=>a.relative_change-b.relative_change||Math.abs(a.delta)-Math.abs(b.delta)||
      a.option.localeCompare(b.option)||a.field.localeCompare(b.field))
    return {moves,threshold:margin,model_version_matches:row.model_version===versions[row.context],
      note:'Only one feature changes. Results describe the current model.'}
  }
  async function request(url,body,method){
    const [route,key,action,value]=url.split('/')
    if(route==='history') {
      const items=inContext(key), active=lessons(key)
      return {...metrics(items),trials:items.map(show).reverse(),minimum,count:active.length,
        features:fixtures.names[key],weights:fit(active)}
    }
    if(!key) {
      const pair=structuredClone(body),context=pair.context
      for(const option of [pair.a,pair.b]) option.name=option.name.trim()
      if(!pair.a.name||!pair.b.name||pair.a.name.toLowerCase()===pair.b.name.toLowerCase())
        throw Error('Give each option a different name.')
      const active=lessons(context)
      const forecast={...predict(pair,fit(active)),model:active.length<minimum?'Fixed rule':'Personal',
        lessons:active.length}
      const row={id:next++,context,pair,forecast,model_version:versions[context],
        locked:new Date().toISOString(),choice:null,answered:null,taught:false,taught_at:null,annotation:''}
      rows.push(row)
      window.cloud?.changed()
      return show(row)
    }
    const row=rows.find(r=>r.id===Number(key))
    if(!row) throw Error('Comparison not found.')
    if(method==='DELETE') {
      if(row.taught) versions[row.context]++
      rows.splice(rows.indexOf(row),1)
      window.cloud?.changed()
      return {removed:row.id}
    }
    if(action==='answer') {
      if(row.choice || !['A','B','tie','skip'].includes(value)) throw Error('Invalid or repeated choice.')
      row.choice=value
      row.answered=new Date().toISOString()
      window.cloud?.changed()
      return show(row)
    }
    if(!row.choice) throw Error('Choose first.')
    if(action==='annotation') {
      row.annotation=body.text.trim().slice(0,600)
      window.cloud?.changed()
      return show(row)
    }
    if(!eligible(row)) throw Error('Only feasible A/B choices can become lessons.')
    if(action==='impact') return replay(row)
    if(action==='sensitivity') return sensitivity(row)
    if(action!=='lesson') throw Error('Unknown action.')
    const enabled=value==='true'
    if(row.taught!==enabled) {
      row.taught=enabled
      if(enabled) row.taught_at=new Date().toISOString()
      versions[row.context]++
      window.cloud?.changed()
    }
    return show(row)
  }

  // Validate the complete incoming snapshot before replacing any live data.
  // Only the two fixed decision contexts may be used as object keys.
  function checked(snapshot) {
    const contexts=['projects','courses']
    const require=ok=>{if(!ok)throw Error('Invalid Tradeoff Lab workspace. No changes applied.')}
    const text=(v,n)=>typeof v==='string'&&v.length<=n
    const int=(v,min,max=Number.MAX_SAFE_INTEGER-1)=>Number.isSafeInteger(v)&&v>=min&&v<=max
    const stamp=v=>text(v,30)&&Number.isFinite(Date.parse(v))
    const array=(a,n)=>Array.isArray(a)&&a.length===n
    const dict=d=>d!==null&&typeof d==='object'&&!Array.isArray(d)&&Object.keys(d).every(k=>contexts.includes(k))
    function checkPair(p,key,locked){
      require(p?.context===key&&int(p.budget,0,1000)&&text(p.note,1600))
      for(const x of [p.a,p.b]){
        require(text(x?.name,70)&&int(x.hours,1,80)&&int(x.cost,0,1000)&&int(x.learn,1,10)&&int(x.use,1,10))
      }
      if(locked)require(p.a.name.trim()&&p.b.name.trim()&&p.a.name.toLowerCase()!==p.b.name.toLowerCase())
    }
    function checkPlan(p){
      // Preserve unfinished edits such as a new unlabeled row and empty weights.
      const numeric=x=>x===''||Number.isFinite(x)
      require(text(p?.title,100)&&numeric(p.budget)&&numeric(p.hours))
      require(array(p.criteria,3)&&p.criteria.every(c=>text(c,100))&&array(p.weights,3)&&p.weights.every(numeric))
      require(Array.isArray(p.rows)&&p.rows.length>=2&&p.rows.length<=30)
      for(const row of p.rows)require(array(row,6)&&text(row[0],100)&&row.slice(1).every(numeric))
    }
    require(snapshot?.schema==='tradeoff.v1')
    const s=structuredClone(snapshot)
    require(dict(s.drafts)&&dict(s.plans)&&dict(s.versions)&&int(s.next,1)&&Array.isArray(s.rows))
    for(const key of contexts)require(int(s.versions[key],0))
    for(const [key,p] of Object.entries(s.drafts))checkPair(p,key,false)
    for(const p of Object.values(s.plans))checkPlan(p)
    let previous=0
    for(const row of s.rows){
      require(int(row?.id,previous+1,s.next-1)&&contexts.includes(row.context))
      previous=row.id
      checkPair(row.pair,row.context,true)
      require(int(row.model_version,0,s.versions[row.context])&&text(row.annotation,600)&&stamp(row.locked))
      require([null,'A','B','tie','skip'].includes(row.choice)&&typeof row.taught==='boolean')
      require(row.choice?stamp(row.answered):row.answered===null)
      const f=row.forecast
      require(int(f?.lessons,0,s.next-1)&&f.model===(f.lessons<minimum?'Fixed rule':'Personal'))
      const budget=predict(row.pair,[0,0,0,0])
      require(f.eligible===budget.eligible&&f.reason===budget.reason)
      if(f.eligible){
        require(Number.isFinite(f.score)&&array(f.contributions,4)&&f.contributions.every(Number.isFinite))
        require(f.prediction===(Math.abs(f.score)<margin?'defer':f.score>0?'A':'B'))
      }else require(f.prediction===budget.prediction&&f.score===null&&array(f.contributions,0))
      require(!row.taught||stamp(row.taught_at))
      require(row.taught_at===null||stamp(row.taught_at)&&eligible(row))
    }
    return s
  }
  if(window.cloud) request.workspace={
    async read(){
      return checked({schema:'tradeoff.v1',next,rows,versions,drafts,plans:Object.fromEntries(plans)})
    },
    async write(snapshot){
      const s=checked(snapshot??{schema:'tradeoff.v1',next:1,rows:[],versions:{projects:0,courses:0},drafts:{},plans:{}})
      next=s.next
      rows=s.rows
      versions=s.versions
      for(const key of Object.keys(drafts))delete drafts[key]
      Object.assign(drafts,s.drafts)
      plans.clear()
      for(const [key,p] of Object.entries(s.plans))plans.set(key,p)
    }
  }
  return request
})()
