// Two projections on the same drawing grid. Their geometry carries no score.
function sculpture(side){
  const paths=[]
  if(side==='a'){
    for(let i=10;i>=0;i--){
      const y=34+i*6
      const angle=(i-5)*-4
      paths.push(`<g transform="translate(96 ${y}) scale(1 .49) rotate(${45+angle})">
        <rect x="-51" y="-51" width="102" height="102" rx="9" fill="var(--shade)" stroke="currentColor" stroke-width="1.8"/>
        <rect x="-43" y="-43" width="86" height="86" rx="6" fill="none" stroke="currentColor" stroke-width=".75"/>
      </g>`)
    }
  } else {
    for(let i=0;i<=36;i++){
      const t=i/36, x=40+113*t, y=72+17*Math.sin(t*5.2-.5)
      paths.push(`<ellipse cx="${x}" cy="${y}" rx="21" ry="44" transform="rotate(${-22+52*Math.cos(t*4-1)} ${x} ${y})"
        fill="var(--shade)" fill-opacity=".22" stroke="currentColor" stroke-width="1.25"/>`)
    }
  }
  return `<svg class="sculpture" viewBox="0 -5 195 147" aria-hidden="true">${paths.join('')}</svg>`
}
