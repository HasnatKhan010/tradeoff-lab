// Pages only. Keep forecasts private to this module until the first answer.
window.demoApi = (() => {
  const {fit,predict,minimum,margin}=Preference
  let next=1
  const rows=[], versions={projects:0,courses:0}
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
  return async (url,body,method)=>{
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
      return show(row)
    }
    const row=rows.find(r=>r.id===Number(key))
    if(!row) throw Error('Comparison not found.')
    if(method==='DELETE') {
      if(row.taught) versions[row.context]++
      rows.splice(rows.indexOf(row),1)
      return {removed:row.id}
    }
    if(action==='answer') {
      if(row.choice || !['A','B','tie','skip'].includes(value)) throw Error('Invalid or repeated choice.')
      row.choice=value
      row.answered=new Date().toISOString()
      return show(row)
    }
    if(!row.choice) throw Error('Choose first.')
    if(action==='annotation') {
      row.annotation=body.text.trim().slice(0,600)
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
    }
    return show(row)
  }
})()
