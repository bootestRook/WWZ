// Shared by the local simulation, the LAN host, and both visual layers.
const CORE = {x:0, y:0, z:5, half:1.25, height:2.65};
const coreUnderAttack = v => v.time-v.coreHit<5;
// Keep the indices of the street objects stable for replicated glass damage.
// The animated model is drawn by props.js, only its chassis goes in physics.
function defenceObjects(objects) {
    const {x,y,z,half,height}=CORE;
    return objects.concat({id:'PowerCore',mat:'metal',shapes:[
        {m:[1,0,0,0,1,0,0,0,1,x,y+height/2,z],size:[2*half,height,2*half]}
    ]});
}
const HEROES = [
    {name:'陆骁',tag:'水上救援队长',color:'#ffa349',bio:'最后一艘渡船靠岸时，陆骁把自己的船票交给了担架上的孩子。'},
    {name:'沈岚',tag:'急诊医师',color:'#50dfc7',bio:'从分诊楼到七号站，她护送了六辆转运车。第七辆还在断桥上。'},
    {name:'程砚',tag:'港区工程师',color:'#f8d263',bio:'他修了二十年的登船闸机。只要还有电，就能让这道门再撑一班船。'},
    {name:'江遥',tag:'无线电调度员',color:'#a8b7ff',bio:'整片江面只剩一个频段有人回答。她记得每一条进港航线。'}
];
const ROLES = [
    ['突击手','疾风','短时间提高射速与换弹速度',0,28,'#ffa349'],
    ['医疗兵','紧急救护','治疗全队并救起倒地者',1,36,'#50dfc7'],
    ['补给员','全队补给','为全队补充弹药',3,40,'#9ad9ff'],
    ['工程师','应急抢修','修复供能核心和已部署的防御设施',0,50,'#f8d263'],
    ['清道夫','震荡投射','在瞄准处造成大范围冲击',2,26,'#ff735e'],
    ['先锋','临时护甲','获得额外护盾，吸收来袭伤害',2,33,'#6ca5ff'],
    ['近卫','破围','击退并震慑周围的感染者',1,20,'#d9b9ff'],
    ['巡航员','伴飞支援','部署自动拦截附近感染者的无人机',3,44,'#a8b7ff']
].map(([name,skill,desc,weapon,cool,color])=>({name,skill,desc,weapon,cool,color}));
// Damage per projectile at each available tier. The sidearm is fixed.
const GUNS = [
    ['潮声 · 突击',32,320,[32,39,48],.106,1.8,1,.012,.014,1,true],
    ['飞鱼 · 速射',42,336,[24,30,36],.074,1.52,1,.019,.010,0,true],
    ['碎浪 · 散射',9,90,[12,14,16],.54,2.25,9,.069,.052,0,false],
    ['长昼 · 精确',18,162,[82,96,112],.235,1.74,1,.006,.026,3,false],
    ['风暴 · 重型',110,330,[43,49,57],.089,3.6,1,.024,.021,2,true],
    ['微光 · 副手',16,112,[26],.18,1.25,1,.014,.023,0,false]
].map(([name,mag,stock,damage,interval,reload,pellets,spread,kick,pierce,auto])=>
    ({name,mag,stock,damage,interval,reload,pellets,spread,kick,pierce,auto}));
GUNS[2].blast = [{radius:1.8,power:20},{radius:2.5,power:103},{radius:3.2,power:132}];
const TIERS = ['Ⅰ','Ⅱ','Ⅲ'];
const SIDEARM = 5;
function gunName(p,gun) {
    return GUNS[gun].name + (gun===SIDEARM ? '' : ' '+TIERS[p.upgrades[gun]]);
}
const FRONTS=['北门广场','西侧货仓','东侧连廊','地下行包厅'];
const SPECIAL=['普通','呼号者','伏击者','蛮冲者','疫蚀者','攀行者','裂囊者','盾臂者'];
const SHOP=[
    ['弹药补给',30,'补满主副武器弹药'],['医疗包',35,'携带一份个人治疗物资'],['修复核心',85,'5 秒未受击可恢复 25 点耐久'],
    ['脉冲电网',70,'减速并持续打击经过的尸群'],['自动机台',105,'自动拦截经过防线的感染者'],['加固围栏',50,'阻滞涌入防区的感染者'],
    ...GUNS.slice(0,5).map((g,i)=>[g.name,[75,70,85,90,160][i],g.mag+' 发弹匣　'+g.stock+' 发备弹']),
    ['应急蓄能',50,'充入 25% 能量，在大型潮汐来袭时自动拦截']
].map(([name,cost,desc])=>({name,cost,desc}));
// Upgrade actions carry both weapon and expected tier. A stale click after
// equipping, or two clicks before a LAN round trip, can never buy another tier.
for (const [gun,g] of GUNS.slice(0,5).entries()) {
    g.upgrades = [];
    for (const [from,cost] of [115,195].entries()) {
        const stage = g.blast?.[from+1];
        const desc = stage ? '爆心伤害 '+stage.power+'　半径 '+stage.radius+' 米' :
            '单发伤害 '+g.damage[from]+' → '+g.damage[from+1];
        g.upgrades.push(SHOP.length);
        SHOP.push({gun,from,cost,desc,name:'升级 · '+g.name.split(' ')[0]+' '+TIERS[from+1]});
    }
}
const DIFFICULTIES=['普通','困难','绝境'];
