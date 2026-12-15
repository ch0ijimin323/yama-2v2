import {tiers, tint, blockNames} from './rules.js'

const $=id=>document.getElementById(id)
const blockPalette=['','#76bf45','#925735','#888897','#814b2b','#409834','#b56d58','#484563','#ff8ead','#ffc679']

function shadeHex(hex, factor){
  const n=parseInt((hex||'#888897').slice(1),16)
  const c=shift=>Math.max(0,Math.min(255,Math.round(((n>>shift)&255)*factor)))
  return '#'+[16,8,0].map(s=>c(s).toString(16).padStart(2,'0')).join('')
}

function heartSvg(mode, kind, idx){
  const isAbs=kind==='absorb'
  const fill=isAbs?'#ffd426':'#ff2030'
  const shade=isAbs?'#cc9200':'#b80d1e'
  const shine=isAbs?'#fff9b8':'#ffffff'
  const emptyBg='#24242499'
  const full=mode==='full', half=mode==='half'
  // 9x9 Yama pixel-art heart (crisp pixel grid, outline class flips white on hurt flash)
  const outline=
    '<path class="h-out" d="M1 1h2v1h1v1h1V2h1V1h2v1h1v3H8v1H7v1H6v1H5v1H4V8H3V7H2V6H1V5H0V2h1V1zm0 1v3h1v1h1v1h1v1h1V7h1V6h1V5h1V2H6v1H5v1H4V3H3V2H1z"/>'
  const bg='<path d="M1 2h2v1h1v1h1V3h1V2h2v3H7v1H6v1H5v1H4V7H3V6H2V5H1V2z" fill="'+emptyBg+'"/>'
  let body=''
  if(full){
    body=
      '<path d="M1 2h2v1h1v1h1V3h1V2h2v3H7v1H6v1H5v1H4V7H3V6H2V5H1V2z" fill="'+fill+'"/>'+
      '<path d="M6 3h2v2H7v1H6v1H5v1H4V7h1V6h1V3z" fill="'+shade+'"/>'+
      '<rect x="2" y="2" width="1" height="1" fill="'+shine+'"/>'
  }else if(half){
    body=
      '<path d="M1 2h2v1h1v5H4V7H3V6H2V5H1V2z" fill="'+fill+'"/>'+
      '<rect x="4" y="4" width="1" height="4" fill="'+shade+'"/>'+
      '<rect x="2" y="2" width="1" height="1" fill="'+shine+'"/>'
  }
  return '<svg class="heart" style="--i:'+idx+'" viewBox="0 0 9 9" shape-rendering="crispEdges" aria-hidden="true">'+bg+body+outline+'</svg>'
}

function swordSvg(tier=0){
  const col=tint[tier]||tint[0]
  const legend=tier===4, epic=tier===3, common=tier===0
  const edge=legend?'#7c3508':epic?'#2a1647':common?'#2d3847':'#142c4c'
  const guard=legend?'#ffcb39':epic?'#d496ff':common?'#9aa8b8':'#ffcf39'
  const grip=legend?'#6b1d38':common?'#6b4432':'#3d2847'
  const core=legend?'#fffbe0':'#f3ffff'
  return '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">'+
    // Diagonal pixel blade outline & two-tone edge
    '<path d="M12 1h3v3h-1v1h-1v1h-1v1h-1v1h-1v1H9v1H8v1H7V9h1V8h1V7h1V6h1V5h1V4h1V3h-1V1z" fill="'+edge+'"/>'+
    '<path d="M12 2h2v2h-1v1h-1v1h-1v1h-1v1H9v1H8V8h1V7h1V6h1V5h1V4h1V2z" fill="'+core+'"/>'+
    '<path d="M13 3h1v1h-1v1h-1v1h-1v1h-1v1H9v1H8v1H7V9h1V8h1V7h1V6h1V5h1V4h1V3z" fill="'+col+'"/>'+
    (legend?'<rect x="3" y="6" width="2" height="2" fill="#ff9e14"/><rect x="8" y="11" width="2" height="2" fill="#ff9e14"/><rect x="11" y="1" width="1" height="1" fill="#fff8b0"/><rect x="14" y="4" width="1" height="1" fill="#fff8b0"/>':'')+
    // Pixel crossguard
    '<path d="M4 7h2v1h1v1h1v1h1v2H7v-1H6v-1H5V9H4V7z" fill="'+edge+'"/>'+
    '<path d="M5 8h1v1h1v1h1v1H7v-1H6V9H5V8z" fill="'+guard+'"/>'+
    // Grip & pommel
    '<path d="M5 10h1v1H5v1H4v1H3v-2h1v-1h1z" fill="'+grip+'"/>'+
    '<rect x="2" y="12" width="2" height="2" fill="'+(legend?'#fff099':guard)+'"/>'+
    '<rect x="6" y="9" width="1" height="1" fill="'+(legend?'#ff5a1f':col)+'"/>'+
    '</svg>'
}

function bowSvg(arrows){
  const dim=arrows===0?' opacity=".55"':''
  return '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"'+dim+'>'+
    // Curved pixel bow limbs
    '<path d="M5 2h3v1h2v1h1v1h1v2h1v3h1v1h-2V9h-1V7h-1V6H9V5H7V4H5V2z" fill="#5e321b"/>'+
    '<path d="M6 3h2v1h2v1h1v2h1v2h1v1h-1V8h-1V6h-1V5H8V4H6V3z" fill="#a65e36"/>'+
    '<rect x="4" y="2" width="1" height="2" fill="#ffcb39"/><rect x="12" y="11" width="2" height="1" fill="#ffcb39"/>'+
    // Bowstring
    '<path d="M5 4h1v1h1v1h1v1h1v1h1v1h1v1h1v1h-1v-1h-1V9H9V8H8V7H7V6H6V5H5V4z" fill="#fff2c2"/>'+
    // Notched pixel arrow
    '<path d="M3 12h1v-1h1v-1h1V9h1V8h1V7h1V6h1V5h1V4h1v1h-1v1h-1v1H9v1H8v1H7v1H6v1H5v1H4v1H3v-1z" fill="#c9894b"/>'+
    '<path d="M11 3h2v2h-1v1h-1V5h-1V4h1V3z" fill="#64f0ff"/>'+
    '<rect x="12" y="3" width="1" height="1" fill="#ffffff"/>'+
    '<path d="M2 11h1v1h1v1H3v1H2v-1h1v-1H2v-1z" fill="#ff5566"/>'+
    '</svg>'
}

function pickSvg(){
  return '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">'+
    // Wooden diagonal shaft
    '<path d="M2 13h1v-1h1v-1h1v-1h1V9h1V8h1V7h1V6h1v1H9v1H8v1H7v1H6v1H5v1H4v1H3v1H2v-1z" fill="#6b3a20"/>'+
    '<path d="M3 12h1v-1h1v-1h1V9h1V8h1V7h1v1H8v1H7v1H6v1H5v1H4v1H3v-1z" fill="#9c5c36"/>'+
    '<rect x="2" y="13" width="2" height="1" fill="#ffbe33"/>'+
    // Sweeping pixel crystal head
    '<path d="M5 2h5v1h2v1h1v2h1v5h-2V7h-1V5H9V4H5V2z" fill="#17304f"/>'+
    '<path d="M6 3h4v1h2v2h1v4h-1V7h-1V5H9V4H6V3z" fill="#46dcff"/>'+
    '<rect x="7" y="3" width="3" height="1" fill="#ecfeff"/><rect x="12" y="7" width="1" height="2" fill="#ecfeff"/>'+
    '<rect x="9" y="5" width="2" height="2" fill="#ffcb39"/>'+
    '</svg>'
}

function blockSvg(m=4){
  const base=blockPalette[m]||'#888897'
  const top=m===1?'#84d44c':shadeHex(base,1.18)
  const left=m===1?'#925735':base
  const right=m===1?'#734429':shadeHex(base,.75)
  let detail=''
  if(m===1){
    detail='<path d="M2 6h2v1h2v1h4V7h2V6h2v2h-2v1h-2v1H6V9H4V8H2V6z" fill="#76bf45"/>'
  }else if(m===6){
    detail='<path d="M2 8h12v1H2V8zm0 3h12v1H2v-1zM5 6h1v2H5V6zm5 3h1v2h-1V9z" fill="#6a3c32"/>'
  }else if(m===4){
    detail='<path d="M4 6h1v7H4V6zm3 1h1v7H7V7zm3 0h1v7h-1V7zm2-1h1v6h-1V6z" fill="#5b321b"/>'
  }else if(m===3){
    detail='<rect x="3" y="8" width="2" height="2" fill="#a7a8b8"/><rect x="10" y="9" width="2" height="2" fill="#636475"/>'
  }
  return '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">'+
    '<path d="M6 2h4v1h2v1h2v8h-2v1h-2v1H6v-1H4v-1H2V4h2V3h2V2z" fill="#181818"/>'+
    '<path d="M6 3h4v1h2v1h1v1H3V5h1V4h2V3z" fill="'+top+'"/>'+
    '<path d="M3 6h5v7H6v-1H4v-1H3V6z" fill="'+left+'"/>'+
    '<path d="M8 6h5v5h-1v1h-2v1H8V6z" fill="'+right+'"/>'+
    detail+'</svg>'
}

function appleSvg(){
  return '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">'+
    '<path d="M5 4h2v1h2V4h2v1h2v2h1v4h-1v2h-2v1H5v-1H3v-2H2V7h1V5h2V4z" fill="#5e3406"/>'+
    '<path d="M5 5h2v1h2V5h2v1h2v5h-1v2H4v-2H3V6h2V5z" fill="#ffd236"/>'+
    '<path d="M9 6h3v5h-1v2H8v-2h1V6z" fill="#e69e0e"/>'+
    '<rect x="4" y="7" width="2" height="2" fill="#fff8c4"/>'+
    '<path d="M7 2h2v1H8v2H7V2z" fill="#6b3a1e"/>'+
    '<path d="M9 2h3v2h-2v1H9V2z" fill="#46d85a"/>'+
    '</svg>'
}

function itemIcon(item){
  if(!item)return ''
  switch(item.k){
    case 'sword': return swordSvg(item.tier)
    case 'bow': return bowSvg(item.arrows)
    case 'pick': return pickSvg()
    case 'block': return blockSvg(item.m)
    case 'apple': return appleSvg()
    default: return ''
  }
}

function itemCount(item){
  if(!item)return {text:'',zero:false}
  if(item.k==='bow'){
    const n=item.arrows??0
    if(n===1)return {text:'',zero:false}
    return {text:String(n),zero:n<=0}
  }
  if(item.k==='block'||item.k==='apple'){
    const n=item.n??0
    if(n<=1)return {text:'',zero:false}
    return {text:String(n),zero:false}
  }
  return {text:'',zero:false}
}

function itemLabel(item){
  if(!item)return ''
  switch(item.k){
    case 'sword': return (tiers[item.tier]||tiers[0])+' 별빛검'
    case 'bow': return '활'
    case 'pick': return '곡괭이'
    case 'block': return (blockNames[item.m]||'블록')+' 블록'
    case 'apple': return '황금 사과'
    default: return ''
  }
}

let lastHeartsKey='', lastHotbarKey='', lastChargeKey='', lastNameKey='', nameTimer=null
let prevHp=null, prevSerial=null, regenUntil=0

export function triggerRegen(ms=5000){
  regenUntil=Math.max(regenUntil,Date.now()+ms)
}

export function renderHud({me, state, slot, practice}={}){
  const bottom=$('bottom'), heartsEl=$('hearts'), hotbarEl=$('hotbar'), chargeEl=$('charge'), nameEl=$('selectedName')
  if(!bottom||!heartsEl||!hotbarEl||!chargeEl||!nameEl)return
  bottom.dataset.v2='1'

  if(!me||me.dead){
    if(lastHeartsKey!=='dead'){
      heartsEl.innerHTML='';heartsEl.className=''
      hotbarEl.innerHTML=''
      chargeEl.innerHTML=''
      nameEl.textContent='';nameEl.classList.remove('fade')
      clearTimeout(nameTimer);nameTimer=null
      lastHeartsKey=lastHotbarKey=lastChargeKey=lastNameKey='dead'
    }
    prevHp=null
    return
  }

  // (a) Hearts: 10 red hearts left-aligned above hotbar (9px at 8px step) + absorption row above
  const maxHp=Math.max(2,Math.round(me.maxHp??20))
  const hp=Math.max(0,Math.min(maxHp,Math.round(me.hp??0)))
  const absorb=Math.max(0,Math.round(me.absorb??0))
  if(prevSerial===me.serial&&prevHp!==null&&hp>prevHp){
    regenUntil=Math.max(regenUntil,Date.now()+1100)
  }
  prevHp=hp;prevSerial=me.serial

  const heartsKey=hp+'/'+maxHp+'/'+absorb
  if(lastHeartsKey!==heartsKey){
    lastHeartsKey=heartsKey
    let html=''
    if(absorb>0){
      const absCount=Math.ceil(absorb/2)
      let absRow=''
      for(let i=0;i<absCount;i++){
        const mode=absorb>=(i+1)*2?'full':'half'
        absRow+=heartSvg(mode,'absorb',i)
      }
      html+='<div class="heart-row absorb" aria-label="흡수 체력 '+absorb+'">'+absRow+'</div>'
    }
    const total=Math.ceil(maxHp/2)
    let hpRow=''
    for(let i=0;i<total;i++){
      const mode=hp>=(i+1)*2?'full':hp===i*2+1?'half':'empty'
      hpRow+=heartSvg(mode,'hp',i)
    }
    html+='<div class="heart-row hp-row" aria-label="체력 '+hp+' / '+maxHp+'">'+hpRow+'</div>'
    heartsEl.innerHTML=html
  }
  heartsEl.classList.toggle('hurt',(me.hurt??0)>0)
  heartsEl.classList.toggle('low',hp>0&&hp<=6)
  heartsEl.classList.toggle('regen',Date.now()<regenUntil)

  // (b) 9-slot hotbar (182:22 Minecraft proportions, 24x24 white selection frame, count hidden when 1)
  const activeSlot=Math.max(0,Math.min(8,slot??me.selected??0))
  const rawSlots=Array.isArray(me.bag?.slots)?me.bag.slots:[]
  const slots=Array.from({length:9},(_,i)=>rawSlots[i]??null)
  const hotbarKey=activeSlot+'|'+JSON.stringify(slots)
  if(lastHotbarKey!==hotbarKey){
    lastHotbarKey=hotbarKey
    hotbarEl.innerHTML=slots.map((item,i)=>{
      const {text,zero}=itemCount(item)
      const name=itemLabel(item)
      const cls=[i===activeSlot?'active':'',!item?'empty':''].filter(Boolean).join(' ')
      return '<button data-slot="'+i+'" class="'+cls+'" aria-label="슬롯 '+(i+1)+(name?' '+name:' 비어 있음')+'">'+
        itemIcon(item)+'<em'+(zero?' class="zero"':'')+'>'+text+'</em></button>'
    }).join('')
  }

  // (c) Crosshair attack indicator (cool 0..1, hidden when full) + unified thin bar for draw/eat
  const cool=typeof me.cool==='number'?Math.max(0,Math.min(1,me.cool)):1
  const draw=typeof me.draw==='number'?Math.max(0,Math.min(1,me.draw)):0
  const eat=typeof me.eat==='number'?Math.max(0,Math.min(1,me.eat)):0
  const showCool=cool<0.995
  const coolPct=Math.round(cool*100), drawPct=Math.round(draw*100), eatPct=Math.round(eat*100)
  const chargeKey=(showCool?coolPct:'')+'|'+(draw>0?drawPct:'')+'|'+(eat>0?eatPct:'')
  if(lastChargeKey!==chargeKey){
    lastChargeKey=chargeKey
    let html=''
    if(showCool)html+='<div class="cool-bar" aria-label="공격 충전 '+coolPct+'%"><i style="width:'+coolPct+'%"></i></div>'
    if(draw>0)html+='<div class="cool-bar draw'+(draw>=0.98?' full':'')+'" aria-label="활 당김 '+drawPct+'%"><i style="width:'+drawPct+'%"></i></div>'
    if(eat>0)html+='<div class="cool-bar eat" aria-label="먹는 중 '+eatPct+'%"><i style="width:'+eatPct+'%"></i></div>'
    chargeEl.innerHTML=html
  }

  // (d) Selected item name: white text centered above hearts, visible ~2s then fades out
  const selectedItem=slots[activeSlot]
  const nameKey=activeSlot+'|'+(me.serial??0)+'|'+(selectedItem?selectedItem.k+':'+(selectedItem.tier??selectedItem.m??''):'empty')
  if(lastNameKey!==nameKey){
    lastNameKey=nameKey
    clearTimeout(nameTimer)
    const label=itemLabel(selectedItem)
    if(!label){
      nameEl.textContent=''
      nameEl.classList.remove('fade')
    }else{
      nameEl.textContent=label
      nameEl.classList.remove('fade')
      nameTimer=setTimeout(()=>nameEl.classList.add('fade'),2000)
    }
  }
}
