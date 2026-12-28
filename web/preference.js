// Numerical companion to model.py. Used for retrospective review and the static demo.
const Preference = (() => {
  const minimum = 4, margin = 0.20
  const rule = [0.95, 0.65, 1.4, 1.15]
  const fields = ['hours','cost','learn','use']
  const scales = [-80,-1000,9,9]
  const delta = p => fields.map((k,i) => (p.a[k]-p.b[k])/scales[i])
  const dot = (x,y) => x.reduce((s,v,i)=>s+v*y[i],0)

  // Solve the positive definite four-coordinate Newton system by elimination.
  function solve(matrix, rhs) {
    const a = matrix.map((row,i)=>[...row,rhs[i]])
    for (let i=0;i<4;i++) {
      const pivot=a[i][i]
      for (let j=i;j<=4;j++) a[i][j]/=pivot
      for (let k=0;k<4;k++) {
        if (k===i) continue
        const factor=a[k][i]
        for (let j=i;j<=4;j++) a[k][j]-=factor*a[i][j]
      }
    }
    return a.map(row=>row[4])
  }

  function fit(rows) {
    if (rows.length<minimum) return [...rule]
    const vectors=rows.map(r=>delta(r.pair).map(v=>r.choice==='A'?v:-v))
    const w=[0,0,0,0]
    // Two mirrored observations per label, L2 penalty 1/C = 0.5, no intercept.
    for (let step=0;step<50;step++) {
      const gradient=w.map(v=>v/2)
      const h=w.map((_,i)=>w.map((_,j)=>i===j?0.5:0))
      for (const x of vectors) {
        const p=1/(1+Math.exp(dot(w,x)))
        for(let i=0;i<4;i++) {
          gradient[i]-=2*p*x[i]
          for(let j=0;j<4;j++) h[i][j]+=2*p*(1-p)*x[i]*x[j]
        }
      }
      const change=solve(h,gradient)
      for(let i=0;i<4;i++) w[i]-=change[i]
      if(Math.max(...change.map(Math.abs))<1e-9) break
    }
    return w
  }

  function predict(pair,w) {
    const ok=['A','B'].filter(k=>pair[k.toLowerCase()].cost<=pair.budget)
    if(ok.length<2) return {prediction:ok[0]||'none',reason:'budget',eligible:false,contributions:[],score:null}
    const contributions=delta(pair).map((x,i)=>x*w[i])
    const score=contributions.reduce((a,b)=>a+b,0)
    return {prediction:Math.abs(score)<margin?'defer':score>0?'A':'B',reason:'margin',
      eligible:true,contributions,score}
  }

  // Ignore display order and names. Treat renamed copies of identical inputs as one family.
  function family(pair) {
    return JSON.stringify([pair.a,pair.b].map(o=>fields.map(k=>o[k])).sort())
  }

  function review(trials,cutoff) {
    const ordered=trials.filter(t=>t.choice).sort((a,b)=>a.id-b.id)
    const training=ordered.filter(t=>t.taught && Date.parse(t.taught_at)<cutoff)
      .sort((a,b)=>Date.parse(a.taught_at)-Date.parse(b.taught_at)||a.id-b.id)
    const seen=new Set(ordered.filter(t=>t.taught_at || Date.parse(t.locked)<cutoff).map(t=>family(t.pair)))
    const out={count:training.length, recent:Math.min(training.length,20),ties:0,skips:0,
      excluded:0, constrained:0, rows:[], ready:training.length>=minimum}
    const models=out.ready?[fit(training),fit(training.slice(-20))]:[]
    for(const t of ordered) {
      if(Date.parse(t.locked)<cutoff) continue
      const key=family(t.pair)
      if(seen.has(key)) {out.excluded++;continue}
      seen.add(key)
      if(t.choice==='tie') {out.ties++;continue}
      if(t.choice==='skip') {out.skips++;continue}
      if(!t.forecast.eligible) {out.constrained++;continue}
      out.rows.push({trial:t, predictions:models.map(w=>predict(t.pair,w).prediction)})
    }
    return out
  }
  return {fit,predict,review,minimum,margin}
})()
if (typeof module!=='undefined') module.exports=Preference
