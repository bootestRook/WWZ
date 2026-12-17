// The atlas stores display-space colours and material masks. Keep its colour
// space all the way through the scene pass, including the reflected street.
fn blockSeed(q: vec2f) -> f32 {
    let cell = bitcast<vec2u>(vec2i(floor(q)));
    var h = cell.x * 0x5cafaacbu + cell.y * 0xcaf31245u;
    h = (h ^ (h >> 16u)) * 0x7feb352du;
    return f32(h >> 8u) / 16777216.0;
}

fn vapor(q: vec2f) -> f32 {
    let w = smoothstep(vec2f(0.0), vec2f(1.0), fract(q));
    let a = mix(blockSeed(q), blockSeed(q + vec2f(1,0)), w.x);
    let b = mix(blockSeed(q + vec2f(0,1)), blockSeed(q + vec2f(1,1)), w.x);
    return mix(a, b, w.y);
}

fn skyColor(dir: vec3f) -> vec3f {
    let h = saturate(dir.y);
    let day = mix(vec3f(.95,.803,.616),vec3f(.208,.305,.375),1.0-exp2(-4.8*h));
    // Stereographic sky. Octaves rotate to conceal axes at the zenith.
    var cloudUV = dir.xz * (5.2 / (.67 + h)) + vec2f(6.8,9.4);
    cloudUV += .34*vapor(cloudUV*1.71);
    var field = 0.0;
    var weight = .49;
    for(var i=0; i<6; i++){
        field += weight * vapor(cloudUV);
        weight *= .53;
        cloudUV = mat2x2f(vec2f(1.66,1.19),vec2f(-1.19,1.66)) * cloudUV;
    }
    let toward = saturate(dot(dir,SUN));
    let rim = pow(toward,20.0);
    let cloud = vec3f(.85,.814,.76) - vec3f(.58,.50,.414) *
        smoothstep(.32,.809,field) + .26*rim;
    let sky = mix(day, cloud, smoothstep(.20,.52,field)*smoothstep(.02,.29,h));
    let halo = mix(sky,vec3f(1,.871,.586),.56*rim + .39*pow(toward,180.0));
    return mix(halo,vec3f(1,.998,.953),smoothstep(.99955,.99988,toward));
}

fn sheet(layer: i32, texels: vec2f, footprint: f32) -> vec4f {
    // The jittered resolve accumulates subpixels across frames. Avoid a
    // second full pixel of blur, particularly on distant glazing bars.
    let mip = clamp(log2(max(.5, footprint))-.57, 0.0, 3.0);
    return textureSampleLevel(atlas, linearRepeat, texels / 512.0, layer, mip);
}

// Coverage of a thin physical strip. Preserve its area below one pixel.
fn stripCoverage(dist:f32, width:f32, pixel:f32) -> f32 {
    return min(width/pixel,saturate((.5*(width+pixel)-abs(dist))/pixel));
}

// Signed distances to the nearest bed and vertical joint, in metres.
// Separate mortar, shadow and bevel bands hold their width on approach.
fn masonry(q:vec2f, pitch:vec2f, stagger:bool, width:f32, pixel:f32) -> vec3f {
    var block = q/pitch;
    if(stagger && (i32(floor(block.y))&1)==1){block.x+=.5;}
    let joint = (fract(block+.5)-.5)*pitch;
    let cut = select(joint.x,joint.y,abs(joint.y)<abs(joint.x));
    let bed = stripCoverage(cut,width,pixel);
    let bevel = stripCoverage(cut+.83*width,.65*width,pixel)
        - stripCoverage(cut-.89*width,.78*width,pixel);
    let tint = (blockSeed(block)-.5)*(1.-smoothstep(.28,.92,pixel/pitch.y));
    return vec3f(bed,bevel,tint);
}

// The station, hospital and subway use glazed tile. Western mills expose
// fired brick under the lime wash. Warehouses retain poured concrete. The
// waterfront and east concourse have cut stone and framed spandrels.
fn wallFinish(uv:vec2f, span:vec2f, center:vec3f, pixel:f32, base:vec3f,
              light:vec3f, reflected:vec3f) -> vec3f {
    let underground = center.y< -1.8 && center.z<60.;
    let terminal = abs(center.x)<101. && center.z> -86. && center.z<58.;
    let hospital = abs(center.x)<139. && center.z< -355.;
    let west = center.x< -164.;
    let perimeter = abs(center.x)>470. || center.z< -546.;
    let mill = west && center.z< -172. && !perimeter;
    // B1 colour changes follow the concourse, pressure gallery, parking
    // deck and cold store in tools/bund/subway.gd, never the camera.
    let garage = underground && center.x>249. && center.z> -130.;
    let service = underground && (center.x< -105. || garage || (center.x>132. && center.z< -307.));
    let cold = underground && center.x>364. && center.z< -133.;
    let tile = (underground || hospital || terminal) && !service && !perimeter && span.y>2.25;
    let stone = !underground && !perimeter && center.x>116. && center.z> -339.;
    let seed = blockSeed(center.xz+center.y*.523);
    let q = uv+.5*span;
    let gap = min(q,span-q);
    let drift = sheet(11,uv*vec2f(7.,11.)+seed*317.,pixel*11.);
    let coord = uv+seed*vec2f(9.13,14.19)+.048*drift.ar;
    let weather = sheet(11,coord*vec2f(27.,19.),pixel*27.);
    let wear = sheet(11,coord*113.,pixel*113.);
    let grain = sheet(11,coord.yx*351.,pixel*351.);
    let grit = sheet(0,coord*817.,pixel*817.).g;
    let detail = 1.-smoothstep(.007,.036,pixel);
    let tooth = (.31*(grain.a-.5)+.93*(grit-.82))*detail;
    let leak = smoothstep(.31,.88,.55*weather.g+.45*wear.g+.23*(grain.r-.5));
    let moss = smoothstep(.32,.75,weather.r+.45*(wear.r-.5)+.37*(drift.r-.5));
    let erosion = .48*weather.a+.29*wear.a+.13*grain.r+.10*drift.r+.36*tooth;
    let chipped = smoothstep(.624,.672,erosion);
    let mineral = base*vec3f(.83,.784,.714)*(.72+.54*grain.a+tooth);
    let y = q.y;
    let cap = span.y-y;
    let foot = 1.-smoothstep(.04,.79,y+.39*(wear.a-.5)+.45*(weather.r-.5));
    let section = span.x/max(1.,round(span.x/(3.87+1.91*seed)));
    let rib = abs(fract(q.x/section+.5)-.5)*section;
    var paint = base;
    var gloss = .0;
    if(cold){
        // Insulated cold-room panels, corrugations, fasteners and rime.
        let strip = fract(q.x/1.12)*1.12;
        let seam = min(strip,1.12-strip);
        let ribbed = stripCoverage(fract(strip/.14)-.5,.35,pixel/.14);
        let screw = length(vec2f(seam-.046,(fract(q.y/.76)-.5)*.76));
        let frost = smoothstep(.39,.81,erosion+.33*foot+.26*exp2(-13.*seam));
        paint = mix(vec3f(.494,.623,.645),vec3f(.812,.868,.814),frost);
        paint *= 1.-.094*ribbed-.69*stripCoverage(seam,.028,pixel)
            +.21*stripCoverage(seam-.021,.013,pixel)-.51*stripCoverage(screw,.032,pixel);
        paint = mix(paint,vec3f(.138,.267,.309),1.-smoothstep(.378,.41,y));
        gloss = .25*smoothstep(-.185,.39,reflected.y)*(1.-frost);
    }else if(tile){
        let transit = underground && !hospital;
        let market = transit && center.x>112.;
        let pitch = select(vec2f(.342,.171),vec2f(.638,.327),terminal || market);
        let cell = masonry(q,pitch,transit && !market,.006,pixel);
        let belt = pitch.y*select(8.,4.,pitch.y>.3);
        let sea = select(vec3f(.155,.402,.405),vec3f(.29,.538,.451),hospital);
        let line = select(vec3f(.145,.365,.391),vec3f(.694,.329,.18),market);
        let accent = select(sea,line,transit);
        let ground = 1.-smoothstep(belt-pixel,belt+pixel,y);
        let trim = stripCoverage(y-belt-1.5*pitch.y,pitch.y,pixel);
        let toe = stripCoverage(y-.5*pitch.y,pitch.y,pixel);
        let cream = mix(base,vec3f(.934,.878,.732),.38);
        paint = mix(cream,accent,ground);
        paint = mix(paint,accent*.62,trim+.71*toe);
        let brass = stripCoverage(y-belt-.041,.066,pixel)*select(.13,.88,terminal || market);
        paint = mix(paint,vec3f(.91,.651,.302),brass);
        paint = mix(paint,vec3f(.28,.246,.193),cell.x*.84);
        paint *= 1.+.155*cell.z+.28*cell.y;
        // A missing tile exposes the rough adhesive in a complete rectangle.
        let lost = smoothstep(.72,.79,.81*weather.a+.63*cell.z+.06*wear.r);
        let damage = max(lost,chipped*.72);
        paint = mix(paint,mineral*.75,damage);
        paint *= 1.+.12*(1.-damage)-lost*.19*cell.y;
        let glaze = smoothstep(-.27,.67,reflected.y+cell.z*.095);
        gloss = (.066+.084*glaze)*(1.-damage)*(1.-cell.x)*(.76+.6*cell.z);
    }else if(mill && span.x>.68){
        let joint = masonry(q,vec2f(.262,.083),true,.01,pixel);
        let clay = mix(vec3f(.483,.249,.166),vec3f(.839,.497,.331),joint.z+.5);
        let ash = vec3f(.576,.529,.446)*(1.+.27*joint.z);
        let brick = mix(select(clay,ash,seed<.25),vec3f(.74,.681,.549),joint.x*.78);
        let expose = erosion+.19*foot+.085*moss+.254*(seed-.5);
        let edge = stripCoverage(expose-.55,.031,max(.022,pixel));
        let missing = smoothstep(.537,.572,expose);
        let render = mix(base,vec3f(.706,.638,.466),.37);
        let aged = mix(render,vec3f(.227,.34,.299),.74*(1.-smoothstep(1.16,1.19,y)));
        paint = mix(aged,brick*(.97+.27*joint.y),missing)* (1.-.33*edge);
        // The bays are tied by raised masonry piers, with an exposed
        // header course at the eaves even where the render survives.
        let pier = min(rib,abs(cap-.215))-.157;
        paint *= .71+.29*smoothstep(.0,.125,pier);
        paint = mix(paint,brick*(.93+.26*joint.y),1.-smoothstep(-pixel,pixel,pier));
        paint *= 1.+.37*stripCoverage(pier,.022,pixel);
    }else if(stone){
        let low = span.y<3.6 || center.z> -152.;
        let pitch = select(vec2f(1.26,.72),vec2f(.746,.311),low);
        let cell = masonry(q,pitch,low,.016,pixel);
        let plinth = 1.-smoothstep(pitch.y-.01,pitch.y+.01,y);
        let reveal = min(gap.y-.185,rib-.134);
        let frame = 1.-smoothstep(.0,.012+pixel,reveal);
        let inset = mix(vec3f(.703,.641,.53),vec3f(.896,.858,.777),seed);
        paint = mix(inset,vec3f(.314,.342,.321),.92*plinth);
        paint *= 1.+.212*cell.z-.54*cell.x+.14*cell.y;
        paint *= .67+.33*smoothstep(.0,.19,reveal);
        paint = mix(paint,mix(vec3f(.455,.417,.324),vec3f(.75,.688,.56),seed),frame);
        paint *= 1.+.29*stripCoverage(reveal+.019,.025,pixel)
            -.53*stripCoverage(reveal+.052,.017,pixel);
        paint = mix(paint,mineral,chipped*.81);
    }else{
        let pitch = vec2f(section/max(1.,round(section/1.71)),1.12);
        let form = masonry(q,pitch,false,.021,pixel);
        let hole = (fract(2.*q/pitch)-.5)*pitch*.5;
        let radius = length(hole);
        let tie = 1.-smoothstep(.019,.025+pixel,radius);
        let rust = (1.-smoothstep(.012,.052,abs(hole.x)+.036*(wear.r-.5)))
            *(1.-smoothstep(.0,.27,abs(hole.y)))*select(.13,1.,hole.y<0.);
        paint *= 1.+.143*form.z-.38*form.x+.18*form.y;
        let stripe = stripCoverage(y-1.16,.372,pixel)+stripCoverage(y-.884,.049,pixel);
        let color = select(vec3f(.208,.396,.417),vec3f(.895,.516,.137),west || service);
        let stencil = abs(fract((q.x+.43*y)*2.07)-.5);
        let hatch = (1.-smoothstep(.36,.37+pixel,rib))*stripCoverage(stencil,.32,pixel*2.07);
        let band = mix(color,vec3f(.163,.159,.135),hatch);
        let visible = select(.0,.87,span.y>1.4 && center.y-span.y*.5<8. && (west || perimeter || service || seed>.33));
        paint = mix(paint,band,visible*stripe*(1.-chipped));
        paint = mix(paint,mineral,chipped*.75);
        paint = mix(paint,vec3f(.411,.193,.072),rust*(.33+.62*leak)*detail);
        paint *= 1.+detail*(-.79*tie+.29*stripCoverage(radius-.026,.008,pixel));
        paint *= 1.-.73*stripCoverage(rib,.042,pixel)+.26*stripCoverage(rib-.037,.036,pixel);
    }
    // A coarse, independent damp field breaks up repeating cracks. Hold
    // real-world grain size at arm's length, fading it before subpixel shimmer.
    let crack = min(1.,.86*wear.b+.62*grain.b)*(.16+.84*moss);
    let film = exp2(-.81*cap)*(.14+.53*leak)+.18*leak*moss;
    let scuff = (.97+.18*(weather.r-.5)+.24*(wear.r-.5)+tooth)*(1.-.57*crack);
    let dirt = mix(vec3f(1.),vec3f(.404,.353,.235),foot*(.72+.28*moss));
    let shade = (1.-.33*exp2(-gap.x*12.))*(1.-min(.74,film));
    return (paint*scuff+gloss)*light*dirt*shade;
}

// Underpasses expose form joints, not the puddles on the opposite face.
// The street is split at openings, so line up its soffit in world space.
fn soffit(q:vec2f,pixel:f32,base:vec3f) -> vec3f {
    let pitch = vec2f(1.26,3.78);
    let seam = masonry(q,pitch,false,.028,pixel);
    let end = abs(fract(q.y/pitch.y+.5)-.5)*pitch.y;
    let bleed = sheet(11,q*vec2f(22.,13.),pixel*22.);
    let grit = sheet(11,q*147.,pixel*147.);
    let leak = smoothstep(.31,.82,.52*bleed.r+.31*bleed.a+.17*grit.a);
    let joint = 1.-.58*seam.x+.17*seam.y+.12*seam.z;
    let stain = (.21+.47*leak)*exp2(-end*5.)+.22*leak;
    return base*joint*(.98+.24*(grit.r-.5)-.36*grit.b-stain);
}

// A facade sheet covers four floors and four bays. Fit the grid to
// complete bays and give each address its own service cores and floor plan.
fn elevation(kind:i32, uv:vec2f, span:vec2f, center:vec3f, pixel:f32,
             base:vec3f, light:vec3f, reflected:vec3f, slope:vec2f) -> vec3f {
    let border = min(.5*span.x - abs(uv.x), .5*span.y - uv.y);
    if(border < .42){
        let stone = masonry(uv,vec2f(.426,.595),false,.014,pixel);
        let casing = .88-.36*stone.x+.15*stone.y+.13*stone.z;
        return base * light * casing * (1.+.25*stripCoverage(border-.091,.052,pixel));
    }
    let pitch = array<f32,8>(1,2.4,2.75,2,2.5,2.2,1.65,3.1);
    let block = blockSeed(center.xz);
    let plan = blockSeed(center.zx+vec2f(61.,12.));
    let modern = kind>=3 && kind<=6;
    let tall = span.y>26. && span.x>10.;
    let floorPitch = select(3.8,4.,kind==2);
    let nominal = vec2f(pitch[kind],floorPitch);
    let ratio = vec2f(.89+.23*plan,.944+.116*block);
    let grid = max(vec2f(1.),round(span/(nominal*ratio)));
    let cell = select(nominal,span/grid,tall);
    let bay = (uv + .5*span) / cell;
    let shift = floor(blockSeed(vec2f(floor(bay.y*.25),block*96.0))*4.0);
    // Match the jamb, sill and lintel of each baked 128 texel bay.
    // Keep the masonry on the front plane and recess just the casement.
    let openings = array<vec3f,8>(vec3f(0.),vec3f(43,32,108),vec3f(45,32,112),
        vec3f(53,29,116),vec3f(30,25,119),vec3f(62,40,113),vec3f(58,6,125),vec3f(35,29,108));
    let opening = openings[kind];
    let extent = vec2f(opening.x,.5*(opening.z-opening.y))*cell/128.;
    let inside = (fract(bay)-vec2f(.5,(opening.y+opening.z)/256.))*cell;
    let frame = extent-abs(inside);
    let edgeDist = min(frame.x,frame.y);
    let near = 1.-smoothstep(.01,.047,pixel);
    let lip = select(.153,.079,modern)*near;
    let offset = clamp(slope*lip,-extent-inside,extent-inside);
    let back = select(vec2f(0.),offset,edgeDist>0.);
    let panel = sheet(kind,(bay+vec2f(shift,floor(block*4.0))+back/cell)*128.0, pixel*49.0);
    // Avoid a window jumping to the next block of glass at the lower sill.
    let tint = blockSeed(floor(bay)+center.xz);
    let height = center.y+uv.y;
    let airy = saturate(.08+reflected.y*.68+height*.005);
    let skyline = vapor((reflected.xz+block)*5.0+uv.x*.034);
    let open = smoothstep(.21,.47,airy-.38*skyline);
    let glass = mix(vec3f(.08,.103,.117),vec3f(.643,.666,.643),.62*airy+.38*open);
    let wallTint = mix(vec3f(.753,.819,.87),vec3f(1.069,1.025,.918),block);
    let patina = wallTint*mix(.89,1.07,plan);
    let occupier = mix(vec3f(.77,.802,.83),vec3f(1.12,1.074,1.04),tint);
    let wall = panel.rgb * light * patina * mix(vec3f(1.),occupier,panel.a);
    let sheen = glass*mix(vec3f(.724,.812,.932),vec3f(1.,.955,.829),plan);
    let glazing = mix(wall,sheen,panel.a*(.27+.42*airy+.21*tint));
    let suite = blockSeed(floor(bay/vec2f(3.,1.))+vec2f(block*215.,31.));
    let blind = smoothstep(.31,.52,suite*.66+.34*tint-fract(1.-bay.y)*.39);
    let curtain = mix(vec3f(.247,.238,.208),vec3f(.524,.51,.478),suite)*light;
    let mirrored = mix(glazing,curtain,panel.a*blind*select(.29,.67,modern));
    // Burned floors cluster in columns. Individual window panes remain
    // jagged at the edges, while empty bays expose the shadow behind them.
    let fire = sheet(11,bay*vec2f(25.,11.)+block*376.,pixel*11.).r;
    let streak = sheet(11,uv*vec2f(46.,14.),pixel*38.);
    let plume = vapor((floor(bay)+.5)*vec2f(.38,.26)+block*65.);
    let burn = fire*.26+plume*.65+tint*.09;
    let soot = smoothstep(.46,.78,burn+.08*(streak.g-.5));
    let broken = tint < .13+.79*soot;
    let pane = abs(fract(bay)-.5);
    let chip = smoothstep(.38,.48,max(pane.x,pane.y)+.28*(streak.a-.5));
    let hole = select(0.,saturate(panel.a*1.94)*(1.-chip),broken);
    var shell = mix(mirrored,vec3f(.028,.036,.041)+.062*streak.r,hole);
    if(near>0.){
        let lime = sheet(0,(uv+block*3.13)*453.,pixel*453.);
        let foot = uv.y+.5*span.y;
        let bricks = kind==1 || kind==7;
        let pitch = select(vec2f(.79,.42),vec2f(.27,.085),bricks);
        let blocks = masonry(vec2f(uv.x,foot),pitch,bricks,.011,pixel);
        let relief = 1.+.16*blocks.z-.32*blocks.x+.22*blocks.y+.85*(lime.g-.825);
        let sill = inside.y+extent.y;
        let drip = 1.-smoothstep(.03,.135,-frame.x);
        let under = stripCoverage(sill+.123,.142,pixel)*drip;
        let stone = shell*relief*(1.-.4*under);
        let shade = smoothstep(.002,.002+pixel,edgeDist);
        let inner = extent-abs(inside+back);
        let reveal = 1.-smoothstep(.0,.009+pixel,min(inner.x,inner.y));
        let dark = select(.52,.86,inner.y<inner.x && inside.y<0.);
        let liner = vec3f(.573,.551,.495)*light*dark*(.85+.27*lime.r);
        let gasket = stripCoverage(edgeDist-.023,.034,pixel);
        let rain = stripCoverage(edgeDist+.027,.018,pixel);
        // Faint opposite frontage behind the glazing bars. Keep the
        // reflection off missing panes and out of the recessed jambs.
        let street = uv+clamp(slope,vec2f(-4.),vec2f(4.))*12.;
        let city = sheet(select(2,3,modern),street*vec2f(44.,32.),pixel*187.).rgb;
        let reflectedLight = city*vec3f(.46,.53,.57)*(.53+.47*airy);
        let reflection = panel.a*(1.-hole)*(.17+streak.g*.29);
        let backlit = mix(shell,reflectedLight,reflection);
        let casement = mix(backlit,liner,reveal)*(.94-.44*gasket);
        let sillLip = stripCoverage(sill+.039,.048,pixel)*drip;
        let trim = vec3f(.864,.821,.766)*light*(.57*rain+.62*sillLip);
        shell = mix(shell,mix(stone,casement,shade)+trim,near);
    }
    // Several bays of cladding can be missing together. Project the opening
    // onto the nearest ceiling, floor, return wall or dark rear partition.
    if(burn>.52 && span.y>10.){
        let rim = burn+.085*(streak.a-.5);
        let slab = abs(fract(bay.y+.5)-.5)*cell.y;
        let pier = abs(fract(bay.x*.5+.5)-.5)*2.*cell.x;
        let width = min(pier-.134,slab-.152)+.19*(streak.r-.47);
        let tear = smoothstep(.622,.691,rim)*smoothstep(-.04,.04+pixel,width);
        let room = vec2f(2.,1.)*cell;
        let at = (fract(bay/vec2f(2.,1.))-.5)*room;
        let edge = (room*.5-sign(slope)*at)/max(abs(slope),vec2f(.005));
        let run = min(min(edge.x,edge.y),3.2);
        let ceiling = select(.45,1.24,slope.y<0.);
        let shade = select(.79,ceiling,edge.y<edge.x);
        let cavity = shade*light*vec3f(.425,.397,.34)*(1.01+.29*streak.a)*exp2(-run*1.05);
        let shellEdge = smoothstep(.59,.655,rim)*(1.-tear);
        shell = mix(shell,light*vec3f(.60,.57,.52)*(.65+streak.r),shellEdge);
        shell = mix(shell,cavity+.018,tear);
    }
    if(tall){
        // Service shafts align across floors. Offset a plant level on a
        // subset of towers, using filtered slats instead of aliasing grille lines.
        let centerBay = floor(grid.x*(.22+.56*plan))+.5;
        let wide = select(.52,1.43,grid.x>13.);
        let shaft = abs(bay.x-centerBay);
        let core = shaft<wide && plan>.44 && grid.x>=6.;
        let period = 7.+floor(6.*block);
        let plant = modern && grid.y>8. && fract((floor(bay.y)+floor(plan*5.)+1.)/period)<.05;
        let trim = mix(vec3f(.217,.25,.26),vec3f(.505,.476,.415),block);
        let ribs = (1.-smoothstep(.049,.19,pixel))*cos(uv.y*27.);
        if(core || plant){
            let jamb = select(pane.x>.458 || pane.y>.443,abs(shaft-wide)<.081,core);
            let vent = select(.55+.12*ribs,.87+.27*streak.g+.23*streak.r,core);
            let tone = select(vent,1.39,jamb);
            let slit = core && !plant && pane.x<.074 && pane.y<.28;
            shell = mix(shell,trim*light*select(tone,.24,slit),.91);
        }else if(modern && block<.49){
            let group = 2.+floor(plan*3.);
            let fin = abs(fract(bay.x/group+.5)-.5)*group*cell.x;
            let width = .099+plan*.185;
            let shade = 1.-smoothstep(width,width+.38+pixel,fin);
            let edge = 1.-smoothstep(width,width+pixel+.044,fin);
            shell = mix(shell*(1.-.43*shade),light*trim*1.35,edge);
        }else if(!modern && plan<.68){
            let ledge = abs(fract((bay.y+.03)*.333333+.5)-.5)*3.*cell.y;
            let cut = 1.-smoothstep(.081,.23+pixel,ledge);
            shell = mix(shell,light*trim*1.67,cut);
        }
    }
    return shell * (.79+.17*smoothstep(.0,13.0,height)) * (1.-.53*soot+.17*(streak.g-.5));
}

fn storefront(p:vec3f, n:vec3f, dir:vec3f, uv:vec2f, span:vec2f,
              center:vec3f, color:vec3f, pixel:f32, side:bool, tower:bool) -> vec3f {
    let gap = span*.5 - abs(uv);
    let edge = min(gap.x,gap.y);
    let bar = abs(fract(uv.x*.86+.5)-.5)/.86;
    let grazing = 1.0-saturate(abs(dot(n,dir)));
    let backing = select(dir.xy,dir.zy,side) / max(.24, 1.0-grazing);
    let seed = blockSeed(vec2f(dot(center.xz,vec2f(5,7)),center.y*4.0));
    let shop = center.y<2.15 && span.x>1.6 && span.y>1.5;
    let offset = floor(fract(seed*vec2f(1,4))*4.0)*128.0;
    // Clip the view ray to a shallow room. This keeps the shelves in their
    // own bay at oblique angles. Its ceiling lights sit above the display.
    let depth = select(.64+seed*.43,.92,shop);
    let halfRoom = max(span*.5,vec2f(.35)) + vec2f(.18,.13);
    let hitWall = (halfRoom - uv*sign(backing))/max(abs(backing),vec2f(.001));
    let travel = min(depth,min(hitWall.x,hitWall.y));
    let inside = uv + backing*travel;
    let roomUV = inside/halfRoom*60.0 + vec2f(64) + offset;
    let shopUV = inside*vec2f(68,78) +
        vec2f(64,128) + vec2f(offset.x, floor(offset.y/256.0)*256.0);
    let room = sheet(select(8,9,shop),select(roomUV,shopUV,shop),pixel*72.0);
    let corner = smoothstep(.0,.12,depth-travel);
    let ceiling = select(.0,1.,hitWall.y<hitWall.x && backing.y>0.);
    let lamp = stripCoverage(travel-.37,.057,pixel)*ceiling*
        (1.-smoothstep(.58,.66,abs(inside.x/halfRoom.x)));
    let reveal = vec3f(.097,.102,.115)+vec3f(.22,.195,.147)*ceiling+
        vec3f(1.,.857,.68)*lamp;
    let display = mix(room.rgb*(.35+.21*seed),reveal*.64,corner);
    let reflected = reflect(dir, n);
    let street = select(p.xy,p.zy,side) + backing*32.0;
    let other = blockSeed(vec2f(street.x*.041,select(0.0,1.0,side)));
    var view = vec3f(.255,.327,.384);
    if(street.y>13.0+other*32.0){
        view = skyColor(reflected);
    }else if(street.y>0.0){
        view = sheet(select(2,5,other<.56),street*vec2f(49,32),pixel*128.0).rgb;
    }
    if(tower){
        let mirror = mirrorColor(p,n,dir);
        view = mix(view,mirror.rgb,mirror.a);
    }
    let refl = mix(view,vec3f(.155,.387,.49),.174);
    let weight = saturate(room.a*select(.91,.69,shop) + .68*grazing*grazing);
    var glass = mix(mix(display,color,.084),refl,weight);
    let spark = pow(saturate(dot(reflected,SUN)),210.0);
    glass += vec3f(1,.905,.64)*spark*.42 + vec3f(.052,.075,.095)*grazing;
    let grime = sheet(0,uv*vec2f(139,22)+offset,pixel*85.).r;
    glass *= (.62+.38*smoothstep(.025,.165,edge))*(.704+.325*grime);
    // At distance the glazing bars taper to their pixel coverage.
    let aa = min(.13,.47*pixel);
    let frame = min(edge-.047,bar-.014);
    let metal = mix(vec3f(.07,.112,.136),vec3f(.58,.599,.53),smoothstep(-aa,.008+aa,frame));
    let wear = sheet(11,uv*113.+offset,pixel*113.);
    let cracks = sheet(11,uv*246.+offset,pixel*246.).b;
    let pane = blockSeed(vec2f(floor(uv.x*.86+.5),seed*43.));
    let split = smoothstep(.46,.79,pane+.28*(wear.r-.5));
    glass = mix(glass,display*.34,split*(1.-smoothstep(.31,.56,bar+.37*(wear.a-.5))));
    glass += cracks*split*vec3f(.4,.418,.417);
    return mix(metal,glass,smoothstep(.008-aa,.014+aa,frame))*(.76+.245*wear.g);
}

// The gap between the two nearest irregular cells measures distance to a
// fracture. Its interior is a single piece of aggregate or facet of glass.
fn aggregate(q:vec2f) -> vec3f {
    var nearest = 8.;
    var next = 8.;
    var tint = 0.;
    for(var y=-1; y<=1; y++){
        for(var x=-1; x<=1; x++){
            let step = vec2f(f32(x),f32(y));
            let cell = floor(q)+step;
            let k = blockSeed(cell);
            let offset = step + .1 + .8*vec2f(k,fract(k*47.1)) - fract(q);
            let d = dot(offset,offset);
            if(d<nearest){
                next = nearest;
                nearest = d;
                tint = fract(k*713.7);
            }else{
                next = min(next,d);
            }
        }
    }
    return vec3f(sqrt(next)-sqrt(nearest),sqrt(nearest),tint);
}

fn fracture(uv:vec2f, depth:f32, pixel:f32, base:vec3f, light:vec3f,
            reflected:vec3f, glass:bool, steel:bool) -> vec3f {
    // Anchor to object space so the texture follows rotating pieces. Offset
    // successive parallel planes to avoid printing identical rows on steps.
    let q = uv + depth*vec2f(.613,-1.294);
    let grain = sheet(0,q*172.0,pixel*172.);
    let fines = sheet(0,q.yx*42.0,pixel*42.);
    let detail = 1.-smoothstep(.025,.082,pixel);
    if(steel){
        return mix(base,vec3f(.51,.493,.48),.59)*light*(grain.a+fines.g-.78);
    }
    if(glass){
        let cell = aggregate(q*9.4);
        let glint = saturate(.26+reflected.y*.39+cell.z*.42);
        let shard = mix(vec3f(.101,.343,.361),vec3f(.819,.983,.979),glint);
        let edge = stripCoverage(cell.x,.067,pixel*9.4);
        return mix(shard,vec3f(.92,.997,1.),edge*.96)*(.697+.39*light);
    }
    // Chipped cement exposes dark inclusions and warmer limestone grains.
    var cement = mix(base,vec3f(.547,.508,.467),.64);
    if(detail>0.){
        let warp = (grain.rg-vec2f(.91,.82))*1.19;
        let chip = aggregate(q*28.6+warp);
        let mineral = mix(vec3f(.371,.342,.31),vec3f(.829,.769,.682),chip.z);
        let bed = smoothstep(.034,.129+.23*pixel*28.6,chip.x);
        let stone = bed*(1.-smoothstep(.2,.52,chip.y+.47*(fines.g-.824)));
        cement = mix(cement,mineral,stone*detail);
        cement *= 1.+.097*(bed-.665)*detail;
    }
    let relief = clamp(.89+1.94*(grain.g-.823)+1.12*(fines.g-.81),.35,1.47);
    return cement*light*relief;
}

// Stagger the joints only on broad walls. A single stone wraps a narrow
// pier. Fit complete courses to each slab, including coping and sill pieces.
fn ashlar(uv:vec2f, span:vec2f, pixel:f32, base:vec3f, seed:f32,
          pier:bool, top:bool) -> vec3f {
    let count = max(vec2f(1.),round(span/vec2f(1.18,select(.535,1.18,top))));
    let moduleSize = span/count;
    let q = uv+span*.5;
    var cell = q/moduleSize;
    cell.x += select(.0,.5,count.x>1. && (i32(floor(cell.y))&1)==1);
    let stone = blockSeed(floor(cell)+vec2f(seed,seed*17.)*197.);
    let gap = min(span-q,q);
    let margin = min(gap.x,gap.y);
    let edge = (fract(cell+.5)-.5)*moduleSize;
    let cut = select(edge.x,edge.y,abs(edge.x)>abs(edge.y));
    let textureUV = uv + vec2f(23.74,8.18)*seed;
    let mineral = sheet(0,textureUV*83.,pixel*83.);
    let fine = sheet(0,textureUV.yx*341.,pixel*341.);
    let washed = sheet(0,textureUV*vec2f(167.,13.),pixel*99.).r;
    let rough = .995+1.39*(mineral.r-.91)+.67*(fine.g-.824);
    let dark = stripCoverage(cut,.012,pixel);
    let lip = stripCoverage(cut+.012,.013,pixel);
    let bevel = stripCoverage(margin,.046,pixel);
    var c = base*rough*mix(vec3f(.91,.913,.915),vec3f(1.035,1.019,.994),stone);
    c *= (1.-.418*dark+.172*lip+.095*bevel);
    if(!top){
        // Runoff gathers below the coping and along recessed pilaster edges.
        let drip = saturate((.924-washed)*9.0);
        let weather = exp2(-3.8*(span.y-q.y)) + .67*exp2(-8.*q.y);
        c *= 1.-min(.43,(.142+.29*drip)*weather);
        if(pier){
            let flute = gap.x-.084;
            c *= 1.-.215*stripCoverage(flute,.019,pixel)
                +.119*stripCoverage(flute+.019,.015,pixel);
        }
    }
    return c;
}

// A torn pane can contain several holes. Trace its visible edge on the
// intact face by probing just beyond each fragment, inside the parent pane.
fn glassRim(p:vec3f,uv:vec2f,span:vec2f,side:bool,pixel:f32) -> f32 {
    let radius = max(.0045,pixel*1.22);
    let reach = vec2f(radius,0.);
    let taps = array<vec2f,4>(reach,-reach,reach.yx,-reach.yx);
    var rim = 0.;
    for(var i=0; i<4; i++){
        let offset = taps[i];
        if(any(abs(uv+offset)>=span*.5)){continue;}
        let delta = vec3f(offset,0.);
        let point = project(p+select(delta,delta.zyx,side),view.screen.zw);
        let xy = (.5+.5*point.xy*vec2f(1,-1)/point.w)*view.screen.xy;
        if(any(xy<vec2f(0.))||any(xy>=view.screen.xy)){continue;}
        let nearer = textureLoad(depthMap,vec2i(xy),0);
        if(nearer<NEAR/(point.w+.013+pixel)){rim=1.;}
    }
    return rim*min(1.,.006/pixel);
}

// Hairline splits emanate from the most recent impact. Each sector has its
// own length, heading and branch point. Sizes and coverage are in metres.
fn stress(uv:vec2f,radius:f32,pixel:f32,glass:bool,c:vec3f,salt:f32) -> vec3f {
    let r = length(uv);
    let t = r/radius;
    if(t<.34 || t>select(1.94,2.64,glass)){return c;}
    let count = select(11.,23.,glass);
    let angle = fract(atan2(uv.y,uv.x)/6.2831853+.5+salt);
    let sector = angle*count;
    let seed = blockSeed(vec2f(floor(sector),salt*217.));
    let width = select(.0043,.0031,glass);
    let end = select(1.36+.48*seed,1.58+1.01*seed,glass);
    let fade = 1.-smoothstep(end-.27,end,t);
    let distance = r*select(33.,19.,glass);
    let node = vec2f(distance,seed*82.);
    let bend = mix(blockSeed(node),blockSeed(node+vec2f(1.,0.)),fract(distance));
    let jagged = (bend-.5)*select(.147,.067,glass);
    let turn = (fract(seed*79.)-.5)*.44 + jagged;
    let axis = fract(sector)-.5-turn;
    let arc = r*(6.2831853/count);
    let trace = stripCoverage(arc*axis,width,pixel);
    let branch = t-(1.07+fract(seed*9.)*.46);
    let split = stripCoverage((axis-branch*select(-.58,.58,seed>.51))*arc,.67*width,pixel)
        * smoothstep(.0,.043,branch)*(1.-smoothstep(.26,.52,branch));
    var crack = max(trace,split)*fade;
    if(glass){
        let adjacent = blockSeed(vec2f((floor(sector)+1.)%count,salt*217.));
        let ring = 1.26+.41*mix(seed,adjacent,fract(sector));
        let web = stripCoverage(r-ring*radius,.0027,pixel)*(.24+.63*seed);
        crack = max(crack,web);
        return mix(c,vec3f(.862,.979,.969),crack*.93);
    }
    return c*(1.-crack*.66);
}

fn airLight(c:vec3f,dir:vec3f,d:f32) -> vec3f {
    let clear = smoothstep(175.,385.,d)*smoothstep(-.045,.29,dir.y);
    let fog = (.805-.154*clear)*(1.-exp2(-max(0.,d-4.)*.0107));
    let haze = mix(vec3f(.658,.668,.64),vec3f(.424,.503,.553),saturate(dir.y*1.64));
    let warmth = pow(saturate(dot(dir,SUN)),4.);
    return mix(saturate(c),mix(haze,vec3f(1.,.831,.608),.75*warmth),fog);
}

fn distress(color:vec3f,p:vec3f,uv:vec2f,span:vec2f,n:vec3f,mat:u32,flags:u32,
            pixel:f32,lit:f32,dir:vec3f,top:bool) -> vec3f {
    let ground = mat==1u || mat==2u || mat==3u || mat==12u || mat==13u;
    let plane = select(uv,p.xz,ground && top);
    let crust = sheet(11,plane*72.,pixel*72.);
    let fines = sheet(11,plane*277.,pixel*277.);
    let stain = sheet(11,plane.yx*26.,pixel*26.);
    let chips = smoothstep(.69,.82,crust.a+.27*(fines.r-.5));
    let cracks = saturate(1.34*crust.b+.65*fines.b);
    var c = color;
    if(ground && top){
        let grit = .94+.18*(crust.r-.5)+.28*(fines.a-.5)+.20*(stain.r-.5);
        let gravel = .29+.35*fines.r;
        c *= grit*(1.-.39*cracks);
        c = mix(c,vec3f(.42,.37,.298)*gravel*(.66+.42*lit),.76*chips);
        if(mat==3u){c*=.48+.51*smoothstep(.24,.55,crust.r+.28*fines.a-.15);}
        if(mat==12u || mat==13u){
            let joint = abs(fract(uv/vec2f(3.46,2.82)+.5)-.5)*vec2f(3.46,2.82);
            let cut = min(joint.x,joint.y);
            c *= 1.-.64*stripCoverage(cut,.028,pixel)+.16*stripCoverage(cut-.024,.012,pixel);
        }
        // Only the lowest, intact patches of the road collect standing water.
        let level = .51*stain.a+.48*crust.r+.09*fines.a;
        let wet = (1.-smoothstep(.34,.419,level))*(1.-.91*chips);
        let fresnel = pow(1.-saturate(abs(dot(n,dir))),3.);
        let pool = mix(vec3f(.27,.317,.351),vec3f(.751,.681,.552),lit*.79+.16*fines.r);
        c = mix(c*.96,pool,(.047+.41*wet)*(.21+.79*fresnel));
    }else if(mat==14u){
        // Scuffs and corrosion on vehicles and street furniture.
        let baked = smoothstep(.31,.76,stain.r+.29*(crust.g-.5));
        let rust = smoothstep(.55,.76,crust.a+.34*(fines.r-.5));
        c *= (1.+.125*(crust.r-.5)+.14*(fines.g-.5))*(1.-.24*baked);
        c = mix(c,vec3f(.272,.135,.07)*(.47+fines.r),rust*.21);
    }else if(mat==4u || (flags&16u)!=0u){
        c *= (.94+.26*(crust.g-.5))*(1.-.36*chips);
    }else{
        let edge = max(0.,.5*span.y-abs(uv.y));
        let wash = smoothstep(.42,.95,crust.g+.38*stain.r+.23*(fines.r-.5));
        let soot = smoothstep(.34,.86,stain.r+.28*(crust.r-.5));
        let black = .17*wash+.17*soot+min(.21,.23*exp2(-edge*2.6));
        let crack = select(.56,.14,(flags&32u)!=0u);
        c *= (1.-black)*(.98+.21*(fines.r-.5)+.23*(crust.r-.5)-crack*cracks);
        c = mix(c,c*vec3f(.62,.507,.421),chips*.57);
        // Rusting tie holes and waterline on cast retaining walls.
        if(!top && mat==0u && (flags&34u)==2u && span.y>1.){
            let q = uv+.5*span;
            let pin = length(fract(q/vec2f(1.14,.86)+.25)-.5);
            c *= 1.-.69*stripCoverage(pin,.041,pixel)-.26*(1.-smoothstep(.14,.73,q.y+.24*crust.a));
        }
    }
    return c;
}

fn surface(p:vec3f, local:vec3f, n:vec3f, ln:vec3f, base:vec3f, size:vec3f,
           origin:vec4f, flags:u32, dir:vec3f, d:f32, lit:f32, impact:vec4f) -> vec3f {
    let center = origin.xyz;
    let mat = (flags >> 10u) & 15u;
    let tower = (flags & 512u) != 0u;
    let side = abs(ln.x)>max(abs(ln.z),abs(ln.y));
    let top = abs(ln.y)>.64;
    let uv = select(select(local.xy,local.zy,side), local.xz, top);
    let span = select(select(size.xy,size.zy,side),size.xz,top);
    let pixel = max(.0001, d * (2.*view.up.w/view.screen.y) / max(.17,abs(dot(n,dir))));
    // The glare on the river breaks into long horizontal facets. Avoid
    // applying the concrete grain and crack pattern to the skyline foreground.
    if((flags&131072u)!=0u){
        let broad=vapor(p.xz*vec2f(.22,.58));
        let wake=sheet(11,p.xz*vec2f(6.,57.)+broad*36.,pixel*39.);
        let wind=sheet(11,p.zx*vec2f(133.,33.)+wake.r*32.,pixel*59.).a;
        let ripple=.42*(wake.r-.5)+.49*(wind-.5)+.18*(broad-.5);
        let fresnel=pow(1.-saturate(-dir.y+.25*ripple),4.);
        let wave=mix(vec3f(.093,.153,.16),vec3f(.435,.468,.446),fresnel);
        let sparkle=smoothstep(.156,.244,ripple);
        let hue=mix(wave,vec3f(.737,.658,.507),sparkle*.57);
        return airLight(hue+.42*ripple,dir,d*.53);
    }
    let reflected = reflect(dir,n);
    let diffuse = dot(n,SUN);
    let sky = indirectLight(p,n,vec3f(.401,.475,.53) + vec3f(.116,.122,.118)*n.y);
    let sun = vec3f(.629,.469,.302) * lit * saturate(diffuse*1.39);
    let light = sky + sun + vec3f(.046,.042,.042) * (1.0-abs(n.y));
    var c = base * light;
    let broken = (flags&16384u)!=0u;
    // Only structural boxes may receive wall courses. Rubble and street
    // props can share their material, with a nonzero mesh index in origin.w.
    let wall = origin.w==0. && !top && !tower && (flags&34u)==2u && mat==0u && span.y>.82 && span.x>.18;
    let overhead = origin.w==0. && top && n.y< -.75 && !tower && (flags&2u)!=0u && min(span.x,span.y)>1.8;
    if(broken){
        c = fracture(uv,dot(local,ln),pixel,base,light,reflected,(flags&16u)!=0u,mat==4u);
    }else if(wall){
        c = wallFinish(uv,span,center,pixel,base,light,reflected);
    }else if(overhead){
        let axis = select(uv,uv.yx,span.x>span.y);
        c = soffit(select(axis,p.xz,mat==12u),pixel,c);
    }else if(mat==10u){
        let crust = sheet(11,uv*356.,pixel*356.);
        c = mix(base,vec3f(.214,.055,.031),.65)*(.43+.65*crust.a)*(.15+light);
        c += vec3f(.147,.12,.113)*pow(1.-saturate(abs(dot(dir,n))),3.)*crust.r;
    }else if(mat==14u){
        let pane = base.b>base.r+.045 && base.b>base.g && base.r<.30;
        let grime = sheet(11,uv*vec2f(267.,133.),pixel*219.);
        let glancing = pow(1.-saturate(abs(dot(n,dir))),3.);
        let reflectedUV = reflected.xz/(1.08+reflected.y*.49)+center.xz*.055;
        let band = sheet(3,reflectedUV*712.+uv*32.,pixel*230.).rgb;
        let towerLine = .21+.36*vapor(reflectedUV*6.);
        let open = smoothstep(towerLine-.052,towerLine+.065,reflected.y+.07*(grime.g-.5));
        let high = mix(vec3f(.749,.773,.773),vec3f(.391,.531,.622),saturate(reflected.y));
        let city = mix(band*vec3f(.42,.465,.49),high,open);
        let reflectedStreet = mix(vec3f(.09,.081,.075),city,smoothstep(-.14,.061,reflected.y));
        let shine = lit*pow(saturate(dot(SUN,reflected)),92.);
        if(pane){
            c = mix(base*light*.70,reflectedStreet,.34+.48*glancing);
            c += shine*vec3f(.859,.675,.486)+vec3f(.06,.071,.067)*grime.b;
        }else{
            let paint = smoothstep(.128,.35,max(base.r,base.g));
            let silt = smoothstep(.11,.66,.77-local.y+.51*(grime.g-.5));
            c = mix(c,c*vec3f(.50,.411,.295)+vec3f(.073,.061,.043),silt*.8);
            c += (reflectedStreet*(.062+.29*glancing)+shine*vec3f(.545,.427,.308))*paint;
        }
    }else if(mat==15u){
        let copper=sheet(11,p.xy*vec2f(122.,61.),pixel*111.);
        c = mix(base*1.44,vec3f(.246,.139,.068),smoothstep(.61,.814,copper.a+.22*copper.b))*light;
    }else if(mat==11u){
        c = vec3f(1.,.267,.058)+base*.17;
    }else if(mat==9u){
        // Sun shows through the back of the folded leaves. Their own
        // optical density still gives a green cast at grazing angles.
        let through = saturate(dot(SUN,dir));
        let incident = (.22+.88*abs(diffuse))*lit;
        let glow = through*through*incident + pow(through,44.0)*(.053+.34*lit);
        c = mix(base,vec3f(base.g*.87,base.g*.69,base.g*.39),.65)*
            (vec3f(.38,.43,.51)+vec3f(.61,.48,.29)*incident+vec3f(.55,.26,.07)*glow);
    }else if((flags&32u)!=0u && !top){
        let across = cross(vec3f(0.,1.,0.),n)*select(sign(ln.z),-sign(ln.x),side);
        let slope = vec2f(dot(dir,across),dir.y)/max(.18,-dot(n,dir));
        c = elevation(i32((flags>>6u)&7u),uv,span,center,pixel,base,light,reflected,slope);
    }else if(mat==5u){
        c = mix(base,vec3f(1,.968,.791),.27);
    }else if((flags&16u)!=0u && !top){
        c = storefront(p,n,dir,uv,span,center,c,pixel,side,tower);
    }else if(mat==8u){
        let barkUV = vec2f(uv.x*167.0+uv.y*11.0,uv.y*58.0);
        let bark = sheet(0,barkUV,pixel*112.0).g;
        c *= .49+.53*bark;
        if(p.y>1.14 && base.r>=base.g){
            c = mix(c,vec3f(.716,.66,.497)*light,.37*smoothstep(.83,1.0,bark));
        }
    }else if(mat>=1u && mat<=3u){
        let stone = sheet(0,uv*64.0,pixel*64.0);
        let fleck = sheet(0,uv*175.0,pixel*175.).g;
        let weather = vapor(uv*.81+.38*stone.g);
        if(mat==1u){
            let offset = p.x-420.-(p.z+242.)*select(4./13.,-.5,p.z> -235.7);
            let cross = p.z> -247.5 && p.z< -235.7;
            let lane = abs(fract(select(offset/5.19,(p.z+241.6)/2.95,cross))-.5);
            let rut = saturate(1.0-abs(lane-select(.153,.273,cross))*10.0);
            let fresnel = pow(1.0-saturate(abs(dot(dir,n))),4.0);
            let damp = smoothstep(.66,.86,weather+.085*rut+.6*(stone.g-.82));
            c *= .891+.97*(stone.g-.83)+.80*(fleck-.82)-.152*rut-.13*damp;
            let pool = vec3f(.446,.548,.643)*(.71+.29*lit);
            c = mix(c,pool,fresnel*(.183+.41*damp)*stone.g);
        }else if(mat==2u){
            c *= .872+1.15*(stone.b-.874)+.66*(fleck-.822)+.105*(weather-.5);
        }else{
            let coverage = smoothstep(.45,.7,stone.g+.48*(fleck-.82)+.156*(weather-.5));
            c = mix(vec3f(.24,.25,.26)*light,c*(.566+.414*stone.g),coverage);
        }
    }else if(mat==4u){
        let steel = sheet(0,uv*vec2f(196,59),pixel*117.0).a;
        let shine = pow(saturate(dot(reflected,SUN)),64.0);
        let gap = .5*span-abs(uv);
        let cut = min(gap.x,gap.y);
        let rim = stripCoverage(cut-.008,.018,pixel);
        let rolled = select(sign(uv.x)*.46,sign(uv.y),gap.y<gap.x);
        let skyBand = smoothstep(.1,.67,reflected.y+.37*rim*rolled);
        let brass = smoothstep(.045,.3,base.r-base.b);
        c *= .927+1.19*(steel-.921)+.076*rolled*rim;
        c += vec3f(1,.94,.765) * (.45*shine*lit+(.086+.132*lit)*rim);
        c += mix(vec3f(.049,.083,.105),vec3f(.186,.162,.09),brass)*skyBand;
        if(tower && !top && size.y>.21){
            c *= .78+.22*smoothstep(.0,.205,.5*size.y-uv.y);
            if(span.y>.45 && span.x>1. && span.y<1.){
                let lip = min(gap.x,gap.y)-.074;
                c *= 1.-.45*stripCoverage(lip,.035,pixel);
                c += vec3f(.112,.174,.145)*stripCoverage(lip-.03,.021,pixel);
            }
        }
    }else if((flags&2u)!=0u || mat==6u){
        if(tower || (!top && max(span.x,span.y)<24.)){
            let anchor = select(center,size,(flags&32768u)!=0u);
            let seed = blockSeed(anchor.xy*3.+anchor.z*7.);
            c = ashlar(uv,span,pixel,c,seed,tower && (flags&4u)!=0u,top);
        }else{
            c *= sheet(0,uv*95.0,pixel*95.0).r;
        }
    }
    if(!broken && (flags&4u)!=0u && d<36.0){
        let stripeUV = select(select(p.xy,p.zy,side),p.xz,top);
        let trim = select(fract((stripeUV.y-.84)*.39)<.065,
            !top && abs(local.y)<min(.092,size.y*.11),(flags&1u)!=0u);
        let dark = fract((stripeUV.x-stripeUV.y)*2.6)>.58;
        let paint = select(vec3f(1,.72,.2),vec3f(.196,.216,.204),dark && trim);
        let k = select(select(.052,.04,(flags&16u)!=0u),.93,trim);
        let scratch = sheet(0,uv*137.,pixel*137.).g;
        c = mix(c,paint*(.376+.634*light)*(.31+.81*scratch),k*(1.0-smoothstep(24.0,36.0,d)));
    }
    if(!broken && (flags&65536u)!=0u && pixel<.055){
        let glass = (flags&16u)!=0u;
        let delta = local-impact.xyz;
        if(impact.w>0. && abs(dot(delta,ln))<select(.055,.16,glass)){
            let planar = select(select(delta.xy,delta.zy,side),delta.xz,top);
            let salt = blockSeed(impact.xy*97.+impact.z*151.);
            c = stress(planar,impact.w,pixel,glass,c,salt);
        }
        if(glass && !top){
            c = mix(c,vec3f(.815,.99,.983),.94*glassRim(p,uv,span,side,pixel));
        }
    }
    if(!broken && !wall && !overhead && mat!=5u && mat!=9u && mat!=10u && mat!=11u){
        c = distress(c,p,uv,span,n,mat,flags,pixel,lit,dir,top);
    }
    return airLight(c,dir,d);
}
