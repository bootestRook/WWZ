// Shared by the local simulation, the LAN host, and both visual layers.
const CORE = {x:0, y:0, z:5, half:1.25, height:2.65};
// The station, both wings and the baggage hall share the defence perimeter.
const inStronghold = p => Math.abs(p.x)<=110 && p.z>=-110 && p.z<=25;
const coreUnderAttack = v => v.time-v.coreHit<5;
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
const GUNS = [
    ['潮声 · 突击',30,240,[32,39,48],.10,1.8,1,.012,.016,1,true],
    ['飞鱼 · 速射',36,288,[24,30,36],.07,1.5,1,.021,.010,0,true],
    ['碎浪 · 散射',1,24,[12,14,16],2.4,2.4,9,.069,.078,0,false],
    ['长昼 · 精确',10,80,[82,96,112],.36,2.25,1,.005,.038,3,false],
    ['风暴 · 重型',100,300,[43,49,57],.12,4.2,1,.023,.027,2,true],
    ['微光 · 副手',12,96,[26],.22,1.3,1,.015,.021,0,false]
].map(([name,mag,stock,damage,interval,reload,pellets,spread,kick,pierce,auto])=>
    ({name,mag,stock,damage,interval,reload,pellets,spread,kick,pierce,auto}));
GUNS[2].blast = [{radius:1.8,power:115},{radius:2.5,power:128},{radius:3.2,power:145}];
GUNS[CLUB] = {name:'铁棍 · 横扫',melee:1,damage:[116,142,174],interval:.42,auto:false,
    range:2.7,targets:7,cosine:.28,stun:.56,mag:0,stock:0};
GUNS[SAW] = {name:'电锯 · 切割',melee:2,damage:[48,60,76],interval:.12,auto:true,
    range:1.95,targets:2,cosine:.88,stun:.14,mag:0,stock:0};
const TIERS = ['Ⅰ','Ⅱ','Ⅲ'];
function gunName(p,gun) {
    return GUNS[gun].name + (gun===SIDEARM ? '' : ' '+TIERS[p.upgrades[gun]]);
}
const FRONTS=['北门广场','西侧货仓','东侧连廊','地下行包厅'];
const SPECIAL=['普通','呼号者','伏击者','蛮冲者','疫蚀者','攀行者','裂囊者','盾臂者'];
const SHOP=[
    ['弹药补给',30,'补满主副武器弹药'],['医疗包',35,'携带一份个人治疗物资'],['修复核心',85,'5 秒未受击可恢复 25 点耐久'],
    ['脉冲电网',70,'减速并持续打击经过的尸群'],['自动机台',105,'自动拦截经过防线的感染者'],['加固围栏',50,'阻滞涌入防区的感染者'],
    ...GUNS.slice(0,SIDEARM).map((g,i)=>[g.name,[75,70,85,90,160][i],
        (g.mag===1?'单发装填':g.mag+' 发弹匣')+'　'+g.stock+' 发备弹',i]),
    ['应急蓄能',50,'充入 25% 能量，在大型潮汐来袭时自动拦截'],
    [GUNS[CLUB].name,65,'横扫前方，震慑成群敌人',CLUB],
    [GUNS[SAW].name,85,'按住攻击，持续切割近处敌人',SAW]
].map(([name,cost,desc,equip])=>({name,cost,desc,equip}));
// Upgrade actions carry both weapon and expected tier. A stale click after
// equipping, or two clicks before a LAN round trip, can never buy another tier.
for (const [gun,g] of GUNS.entries()) {
    if (gun===SIDEARM) continue;
    g.upgrades = [];
    for (const [from,cost] of [115,195].entries()) {
        const stage = g.blast?.[from+1];
        const desc = stage ? '爆心伤害 '+stage.power+'　半径 '+stage.radius+' 米' :
            (g.melee?'每击伤害 ':'单发伤害 ')+g.damage[from]+' → '+g.damage[from+1];
        g.upgrades.push(SHOP.length);
        SHOP.push({gun,from,cost,desc,name:'升级 · '+g.name.split(' ')[0]+' '+TIERS[from+1]});
    }
}
const DIFFICULTIES=['普通','困难','绝境'];
