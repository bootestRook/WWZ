// Shared by the local simulation, the LAN host, and both visual layers.
const CORE = {x:0, y:0, z:5, half:1.25, height:2.65};
// The station, both wings and the baggage hall share the defence perimeter.
const inStronghold = p => Math.abs(p.x)<=110 && p.z>=-110 && p.z<=25;
const coreUnderAttack = v => v.time-v.coreHit<5;
// A normal first hit removes less than one point. Reserve 100% for an
// intact core and 0% for the defeat state.
const corePercent = hp => hp>=100 ? 100 : hp>0 ? Math.max(1,Math.min(99,Math.round(hp))) : 0;
// Keep the indices of the street objects stable for replicated glass damage.
// The animated model is drawn by props.js, only its chassis goes in physics.
function defenceObjects(objects) {
    const {x,y,z,half,height}=CORE;
    return objects.concat({id:'PowerCore',mat:'metal',shapes:[
        {m:[1,0,0,0,1,0,0,0,1,x,y+height/2,z],size:[2*half,height,2*half]}
    ]});
}
const HOOK = {range:65,missTime:.3};
const ULT_COST = 5400;
const HEROES = [
    {name:'陆骁',tag:'水上救援队长',color:'#ffa349',bio:'最后一艘渡船靠岸时，陆骁把自己的船票交给了担架上的孩子。',
        ult:'破潮光矛',desc:'向准星发射 85 米贯穿光束，对沿途敌人造成 1200 点伤害。'},
    {name:'沈岚',tag:'急诊医师',color:'#50dfc7',bio:'从分诊楼到七号站，她护送了六辆转运车。第七辆还在断桥上。',
        ult:'生命方舟',desc:'立即救起倒地队友，全队生命回满并获得 180 点护盾。'},
    {name:'程砚',tag:'港区工程师',color:'#f8d263',bio:'他修了二十年的登船闸机。只要还有电，就能让这道门再撑一班船。',
        ult:'雷暴封锁',desc:'在准星落点展开 11 米电场，持续 9 秒，每半秒电击并震慑敌人。'},
    {name:'江遥',tag:'无线电调度员',color:'#a8b7ff',bio:'整片江面只剩一个频段有人回答。她记得每一条进港航线。',
        ult:'群星齐射',desc:'锁定前方 70 米内最多 24 名敌人，每个目标遭受 760 点打击。'}
];
const ROLES = [
    ['突击手','疾风','10 秒内射速提升约 61%，换弹速度提升 70%。',0,28,'#ffa349'],
    ['医疗兵','紧急救护','全队恢复 55 点生命，倒地者以 45 点生命起身。',1,36,'#50dfc7'],
    ['补给员','全队补给','补满全队枪械弹药，碎浪仍需单发装填。',3,40,'#9ad9ff'],
    ['工程师','应急抢修','核心恢复 20 耐久，所有在役工事修复 50%。',0,50,'#f8d263'],
    ['清道夫','震荡投射','引爆准星落点，8 米内造成最高 235 点伤害。',2,26,'#ff735e'],
    ['先锋','临时护甲','将自身护盾补至 100 点，优先抵消伤害。',7,33,'#6ca5ff'],
    ['近卫','破围','击退 6 米内敌人，造成 116 点伤害并震慑 1.25 秒。',6,20,'#d9b9ff'],
    ['巡航员','伴飞支援','无人机伴飞 20 秒，自动射击 26 米内的敌人。',3,44,'#a8b7ff']
].map(([name,skill,desc,weapon,cool,color])=>({name,skill,desc,weapon,cool,color}));
// Stable weapon IDs are shared by the simulator, renderer and LAN snapshots.
const SIDEARM = 5, CLUB = 6, SAW = 7;
const AMMO = [
    {name:'步枪弹',rounds:60,cost:20},
    {name:'轻型弹',rounds:72,cost:15},
    {name:'霰弹',rounds:6,cost:25},
    {name:'精确弹',rounds:20,cost:24}
];
const GUNS = [
    ['潮声 · 突击',30,240,[32,39,48,51,54,57,60,64,68,72],.10,1.8,1,.012,.016,1,true],
    ['飞鱼 · 速射',36,288,[24,30,36,38,40,42,45,48,51,54],.07,1.5,1,.021,.010,0,true],
    ['碎浪 · 散射',1,24,[12,14,16,17,18,19,20,21,22,24],2.4,2.4,9,.069,.078,0,false],
    ['长昼 · 精确',10,80,[82,96,112,120,128,136,144,152,160,172],.36,2.25,1,.005,.038,3,false],
    ['风暴 · 重型',100,300,[43,49,57,61,65,69,73,78,83,88],.12,4.2,1,.023,.027,2,true],
    ['微光 · 手枪',12,96,[26,33,42,45,48,51,54,57,60,64],.22,1.3,1,.015,.021,0,false]
].map(([name,mag,stock,damage,interval,reload,pellets,spread,kick,pierce,auto],i)=>
    ({name,mag,stock,damage,interval,reload,pellets,spread,kick,pierce,auto,ammoType:[0,1,2,3,0,1][i]}));
GUNS[2].blast = [115,128,145,154,163,172,181,190,200,215].map((power,i)=>
    ({power,radius:[1.8,2.5,3.2,3.3,3.4,3.5,3.6,3.7,3.8,4][i]}));
GUNS[CLUB] = {name:'铁棍 · 横扫',melee:1,damage:[116,142,174,185,196,207,218,231,244,260],interval:.42,auto:false,
    range:2.7,targets:7,cosine:.28,stun:.56,mag:0,stock:0};
GUNS[SAW] = {name:'电锯 · 切割',melee:2,damage:[48,60,76,81,86,91,96,102,108,116],interval:.12,auto:true,
    range:1.95,targets:2,cosine:.88,stun:.14,mag:0,stock:0};
const LEVEL_CAP = 10;
const TRAINING = {
    skill:{name:'职业技能',costs:[55,70,85,100,115,130,145,160,175]},
    ult:{name:'角色大招',costs:[75,95,115,135,155,175,195,215,235]},
    health:{name:'生命上限',unit:'',values:[100,125,150,175],costs:[80,130,190]},
    armor:{name:'护甲减伤',unit:'%',values:[0,8,16,24],costs:[90,150,210]},
    reload:{name:'换弹加速',unit:'%',values:[0,15,30,45],costs:[65,110,160]},
    medicine:{name:'医疗包恢复',unit:'',values:[75,95,115,135],costs:[50,85,120]}
};
function initialRanks() {
    return Object.fromEntries(Object.keys(TRAINING).map(key=>[key,0]));
}
function trainingValue(p,key) {
    return TRAINING[key].values[p.ranks[key]];
}
function abilityTrack(p,key) {
    return key==='skill'?SKILL_POWER[p.role]:ULT_POWER[p.hero];
}
function abilityBonus(p,key) {
    return abilityTrack(p,key).builds[p[key+'Tree']];
}
function abilityPath(p,key) {
    const tree=p[key+'Tree'];
    if(tree)return abilityTrack(p,key).paths.find(path=>tree&path.mask);
}
function skillPower(p) {
    return SKILL_POWER[p.role].values[p.ranks.skill]+(abilityBonus(p,'skill').boost??0);
}
function ultPower(p) {
    return ULT_POWER[p.hero].values[p.ranks.ult]+(abilityBonus(p,'ult').boost??0);
}
function skillCooldown(p,rank=p.ranks.skill) {
    return ROLES[p.role].cool*(100-rank*2-(abilityBonus(p,'skill').cooldown??0))/100;
}
function reserve(p,gun=p.gun) {
    return p.reserves[GUNS[gun]?.ammoType] ?? 0;
}
function weaponSlot(p,slot) {
    const active=slot===p.slot;
    return {gun:slot===0?p.primary:p.secondary,ammo:active?p.ammo:p.otherAmmo,
        level:active?p.level:p.otherLevel,tree:active?p.tree:p.otherTree};
}
function pickupSlot(p) {
    return p.primary<0?0:p.secondary<0?1:p.slot;
}
function gunName(w,short=false) {
    if(w.gun<0)return '空槽';
    const name=GUNS[w.gun].name,path=weaponPath(w);
    return (short?name.split(' ')[0]:name)+' '+(w.level+1)+'级'+(path?' · '+path.name:'');
}
const FRONTS=['北门广场','西侧货仓','东侧连廊','地下行包厅'];
// Kind is the stable wire and model ID. Skill selects the attack and its
// animation separately, so sharing a move never changes a unit's rank.
// Name, rank, base HP, strike, metres/second, scale, skill.
const INFECTED=[
    ['游荡者',0,90,8,5.15,1,0],
    ['呼号者',1,150,7,4.60,1.37,1],
    ['伏击者',1,135,11,6.60,1.32,2],
    ['蛮冲者',1,360,20,5.00,1.48,3],
    ['疫蚀者',1,195,8,4.80,1.38,4],
    ['攀行者',1,145,10,6.30,1.33,5],
    ['裂囊者',1,130,23,5.85,1.40,6],
    ['盾臂者',1,245,14,4.45,1.44,7],
    ['疾行者',0,68,6,6.45,.91,0],
    ['滞行者',0,115,10,4.55,1.04,0],
    ['追风者',0,78,7,6.05,.97,0],
    ['硬皮者',0,122,7,4.75,1.03,0],
    ['拾荒者',0,74,9,5.55,.94,0],
    ['搬运工',0,109,12,4.65,1.04,0],
    ['迷途客',0,88,9,5.25,.99,0],
    ['枯瘦者',0,62,11,5.75,.90,0],
    ['码头工',0,104,10,4.85,1.02,0],
    ['撼地者',1,320,24,4.55,1.47,6],
    ['疾爪者',1,175,16,7.15,1.31,2],
    ['腐沼者',1,230,12,4.65,1.41,4],
    ['破城巨兽',2,3600,56,5.40,2.14,3],
    ['腐海母体',2,3900,44,4.65,2.06,4],
    ['丧钟',2,4300,50,5.10,2.10,1],
    ['掠影',2,4050,54,7.30,2.02,2],
    ['沉锚',2,5400,64,4.75,2.18,6]
].map(([name,rank,hp,strike,speed,scale,skill],kind)=>({kind,name,rank,hp,strike,speed,scale,skill}));
const SPECIAL=INFECTED.map(t=>t.name);
const isElite=kind=>INFECTED[kind].rank===1;
const isBoss=kind=>INFECTED[kind].rank===2;
const isSpecial=kind=>INFECTED[kind].rank!==0;
const RUNNERS=INFECTED.filter(t=>!t.rank);
const ELITES=INFECTED.filter(t=>isElite(t.kind));
const BOSSES=INFECTED.filter(t=>isBoss(t.kind));
function ammoOffer(ammoType) {
    const {name,rounds,cost}=AMMO[ammoType];
    return {name,rounds,cost,ammoType};
}
function gunOffer(equip) {
    const g=GUNS[equip];
    return {name:g.name,cost:[110,90,130,125,185,45,70,100][equip],equip};
}
const SHOP=[
    ammoOffer(0),
    {name:'医疗包',cost:30},
    {name:'修复核心',cost:100},
    {name:'脉冲电网',cost:90,desc:'减速并电击尸群'},
    {name:'自动机台',cost:140,desc:'自动射击敌人'},
    {name:'加固围栏',cost:60,desc:'阻碍敌人通行'},
    ...[0,1,2,3,4].map(gunOffer),
    {name:'应急蓄能',cost:65},
    ...[CLUB,SAW,SIDEARM].map(gunOffer),
    ...[1,2,3].map(ammoOffer)
];
for(const [id,offer] of SHOP.entries()) {
    if(offer.ammoType!==undefined)AMMO[offer.ammoType].offer=id;
}
// Upgrade actions carry both weapon and expected tier. A stale click after
// equipping, or two clicks before a LAN round trip, can never buy another tier.
for (const [gun,g] of GUNS.entries()) {
    const costs=gun===SIDEARM?[35,45,55,65,75,85,95,105,115]:
        gun===4?[65,85,105,125,145,165,185,205,225]:[50,65,80,95,110,125,140,155,170];
    g.upgrades=costs.map((cost,from)=>
        SHOP.push({gun,from,cost,name:g.name.split(' ')[0]+' '+(from+2)+'级'})-1);
}
for (const [key,track] of Object.entries(TRAINING)) {
    track.upgrades=track.costs.map((cost,from)=>{
        const level=track.values ? track.values[from+1]+track.unit : (from+2)+'级';
        return SHOP.push({training:key,from,cost,name:track.name+' '+level})-1;
    });
}
// Each path has an exclusive entry, two independently purchasable nodes
// and a final node that requires both. One four-bit group per path.
const WEAPON_PATHS = [
    [ // 潮声
        ['贯穿',['pierce',1],['spread',20],['damage',10],['pierce',2]],
        ['突袭',['rate',12],['reload',20],['spread',15],['rate',18]],
        ['猎杀',['special',20],['head',20],['damage',10],['special',35]]
    ],
    [ // 飞鱼
        ['疾射',['rate',15],['spread',20],['reload',25],['rate',20]],
        ['稳射',['spread',30],['head',25],['rate',10],['damage',22]],
        ['穿甲',['pierce',1],['damage',12],['special',20],['pierce',1]]
    ],
    [ // 碎浪
        ['爆破',['radius',.6],['power',20],['reload',15],['power',40]],
        ['集束',['spread',25],['pellets',2],['special',25],['pellets',4]],
        ['快装',['reload',25],['radius',.4],['damage',15],['reload',35]]
    ],
    [ // 长昼
        ['狙击',['head',30],['spread',30],['reload',20],['head',50]],
        ['贯通',['pierce',2],['damage',10],['rate',15],['pierce',3]],
        ['斩首',['special',25],['head',20],['damage',12],['special',40]]
    ],
    [ // 风暴
        ['压制',['rate',15],['spread',20],['pierce',1],['rate',20]],
        ['重炮',['damage',15],['special',20],['spread',15],['damage',22]],
        ['续战',['reload',30],['rate',12],['damage',10],['reload',45]]
    ],
    [ // 微光
        ['快拔',['reload',25],['rate',15],['spread',20],['rate',25]],
        ['神射',['head',35],['spread',30],['damage',15],['head',55]],
        ['破甲',['special',25],['pierce',1],['damage',12],['special',45]]
    ],
    [ // 铁棍
        ['横扫',['targets',3],['range',.3],['rate',12],['targets',5]],
        ['震荡',['stun',.25],['targets',2],['damage',15],['stun',.5]],
        ['重击',['damage',18],['range',.4],['special',25],['damage',28]]
    ],
    [ // 电锯
        ['狂转',['rate',12],['range',.25],['damage',12],['rate',18]],
        ['清场',['targets',1],['stun',.2],['range',.35],['targets',2]],
        ['撕裂',['special',25],['damage',15],['rate',10],['special',40]]
    ]
];
const TALENT_STATS={
    damage:['直接伤害','%'],special:['精英与首领伤害','%'],head:['爆头伤害','%'],
    rate:['攻击速度','%'],reload:['换弹速度','%'],spread:['散布','%'],pierce:['穿透',' 人'],
    radius:['爆炸半径',' 米'],power:['爆心伤害','%'],pellets:['弹丸',' 枚'],
    targets:['命中上限',' 人'],range:['攻击距离',' 米'],stun:['震慑时间',' 秒']
};
function weaponPath(w) {
    if(w.tree)return GUNS[w.gun].paths.find(path=>w.tree&path.mask);
}
function canLight(w,node) {
    if(w.level!==LEVEL_CAP-1 || (w.tree&node.bit))return false;
    return node.requires ? (w.tree&node.requires)===node.requires : w.tree===0;
}
function weaponConfig(w) {
    return w.tree ? weaponBuilds[w.gun][w.tree] : GUNS[w.gun];
}
// Bake the five valid configurations per path once. Prediction and the
// authority can then read the same timings without allocating per frame.
function buildWeapon(g,bonus) {
    const factor=stat=>1+(bonus[stat]||0)/100;
    const config={...g,interval:g.interval/factor('rate'),specialDamage:factor('special'),
        headDamage:factor('head'),damage:g.damage.map(n=>n*factor('damage'))};
    if(g.melee){
        for(const stat of ['range','targets','stun'])config[stat]+=bonus[stat]||0;
    }else{
        config.spread*=1-(bonus.spread||0)/100;
        config.reload/=factor('reload');
        config.pierce+=bonus.pierce||0;
        config.pellets+=bonus.pellets||0;
        if(g.blast)config.blast=g.blast.map(b=>({power:b.power*factor('power'),radius:b.radius+(bonus.radius||0)}));
    }
    return config;
}
function makePaths(routes,owner,stats) {
    return routes.map(([name,...steps],index)=>{
        const shift=index*4;
        const nodes=steps.map(([stat,value],i)=>{
            const [label,unit]=stats[stat];
            const sign=['spread','cooldown','haste'].includes(stat)?'−':'+';
            const node={stat,value,name:label,effect:sign+value+unit,
                bit:1<<(shift+i),requires:[0,1,1,7][i]<<shift,offer:SHOP.length};
            SHOP.push({...owner,from:LEVEL_CAP-1,node,cost:[150,100,100,210][i],name:name+' · '+label+' '+node.effect});
            return node;
        });
        return {name,nodes,mask:15<<shift};
    });
}
function pathBuilds(paths,compose) {
    const builds={0:{}};
    for(const [index,path] of paths.entries())for(const bits of [1,3,5,7,15]){
        const tree=bits<<(index*4),bonus={};
        for(const n of path.nodes)if(tree&n.bit)bonus[n.stat]=(bonus[n.stat]||0)+n.value;
        builds[tree]=compose(bonus);
    }
    return builds;
}
const weaponBuilds=GUNS.map((g,gun)=>{
    g.specialDamage=g.headDamage=1;
    g.paths=makePaths(WEAPON_PATHS[gun],{gun},TALENT_STATS);
    return pathBuilds(g.paths,bonus=>buildWeapon(g,bonus));
});

// A row describes one ability in loadout order: base, step per level,
// then three independent four-node routes. Values are additive within a route.
const ABILITY_STATS={
    cooldown:['基础冷却','%'],rate:['射速','%'],reload:['换弹速度','%'],
    revive:['救起生命',' 点'],shield:['全队护盾',' 点'],share:['队友护盾',' 点'],
    heal:['自身治疗',' 点'],med:['全队医疗包',' 个'],repair:['工事修复','%'],
    radius:['作用半径',' 米'],stun:['震慑时间',' 秒'],range:['射程',' 米'],
    damage:['单次伤害',' 点'],refund:['保留充能','%'],haste:['全队技能冷却',' 秒']
};
function abilities(training,rows) {
    return rows.map(([label,unit,base,step,...routes],index)=>{
        const values=Array.from({length:LEVEL_CAP},(_,rank)=>base+rank*step);
        const paths=makePaths(routes,{training,index},{...ABILITY_STATS,boost:[label,unit]});
        return {label,unit,values,paths,builds:pathBuilds(paths,bonus=>bonus)};
    });
}
const SKILL_POWER=abilities('skill',[
    ['疾风持续',' 秒',10,1,
        ['狂飙',['rate',12],['reload',15],['boost',1],['rate',18]],
        ['速装',['reload',25],['rate',10],['cooldown',4],['reload',35]],
        ['长风',['boost',1],['rate',8],['reload',15],['boost',2]]],
    ['全队治疗',' 点',55,10,
        ['急救',['revive',25],['boost',15],['shield',30],['revive',55]],
        ['防护',['shield',45],['revive',20],['boost',10],['shield',65]],
        ['巡诊',['cooldown',6],['boost',15],['shield',30],['cooldown',10]]],
    ['备弹补至','%',100,10,
        ['军需',['boost',25],['cooldown',6],['med',1],['boost',45]],
        ['战地包',['med',1],['boost',20],['shield',35],['med',2]],
        ['护送',['shield',45],['cooldown',5],['boost',20],['shield',60]]],
    ['核心修复',' 点',20,5,
        ['重建',['boost',15],['repair',15],['cooldown',5],['boost',20]],
        ['加固',['repair',20],['shield',35],['boost',10],['repair',30]],
        ['抢险',['cooldown',7],['repair',20],['shield',40],['cooldown',10]]],
    ['爆心伤害',' 点',235,45,
        ['高爆',['boost',120],['radius',1],['cooldown',4],['boost',200]],
        ['冲击波',['radius',2],['boost',90],['stun',.5],['radius',3]],
        ['震撼',['stun',1],['radius',1],['cooldown',8],['stun',2]]],
    ['自身护盾',' 点',100,20,
        ['铁壁',['boost',65],['heal',30],['cooldown',5],['boost',105]],
        ['掩护',['share',60],['boost',45],['heal',25],['share',90]],
        ['复苏',['heal',50],['cooldown',8],['boost',35],['heal',75]]],
    ['破围伤害',' 点',116,22,
        ['重压',['boost',65],['radius',1],['cooldown',6],['boost',110]],
        ['清障',['radius',2],['stun',.5],['boost',55],['radius',2]],
        ['镇压',['stun',1],['cooldown',8],['radius',1],['stun',1.5]]],
    ['无人机伴飞',' 秒',20,1,
        ['猎隼',['damage',22],['range',6],['rate',10],['damage',36]],
        ['蜂群',['rate',18],['damage',15],['boost',2],['rate',32]],
        ['远巡',['range',9],['boost',4],['cooldown',5],['range',15]]]
]);
const ULT_POWER=abilities('ult',[
    ['贯穿伤害',' 点',1200,200,
        ['聚能',['boost',450],['range',15],['refund',8],['boost',750]],
        ['横贯',['radius',.75],['boost',300],['range',15],['radius',1.25]],
        ['回流',['refund',12],['radius',.5],['boost',250],['refund',18]]],
    ['全队护盾',' 点',180,20,
        ['庇护',['boost',70],['med',1],['haste',5],['boost',110]],
        ['后援',['med',1],['boost',60],['refund',12],['med',2]],
        ['协同',['haste',8],['refund',10],['boost',50],['haste',12]]],
    ['电场持续',' 秒',9,1,
        ['雷击',['damage',45],['radius',2],['boost',2],['damage',65]],
        ['封域',['radius',3],['stun',.5],['boost',2],['radius',4]],
        ['余电',['boost',3],['refund',15],['damage',30],['boost',5]]],
    ['锁定上限',' 人',24,3,
        ['集火',['damage',160],['range',10],['boost',5],['damage',280]],
        ['星幕',['boost',12],['damage',120],['range',15],['boost',22]],
        ['回响',['refund',12],['boost',6],['damage',100],['refund',18]]]
]);
const DIFFICULTIES=['普通','困难','绝境'];
