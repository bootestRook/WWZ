// World [x,y,z] at the soles. Across each turn t indexes adjacent tracks;
// vary spacing with the usable width, narrowing only at the actual obstacles.
function createLanes(){
    const floor=points=>points.map(([x,z])=>[x,0,z]);
    const tracks=(count,make)=>Array.from({length:count},(_,i)=>make(i-(count-1)/2));

    // The city's centre lines graze a few wrecks. Replace just those vertices
    // [index,x,z] on the local copy so both shoulders and feet have clearance.
    const bends=[
        [[5,-9.59,-134.03],[8,-7.28,-124.34],[9,-4.8,-121.75],[10,-3.59,-119.45],[14,-16.73,-104.31]],
        [[9,-3.85,-119.45]],
        [[11,-9.7,-107.37],[12,-10.33,-106.96],[13,-11,-106.96],[16,-16.73,-103.93]],
        [[4,-10.33,-135.05],[5,-9.94,-135],[9,-4.44,-120.15],[10,-4.11,-119.45],[13,-6.67,-111.55],[17,-15.43,-108.69]],
        [[2,15.49,-136.17],[3,14,-135.16],[6,1.49,-120.61],[12,8.92,-104]],
        [[5,16.76,-138.29],[14,4.17,-109.96]],
        [[8,2.67,-121.51],[10,1.54,-120.28],[11,2.67,-118.85]],
        [[8,13.67,-135.16]]
    ];
    // The two wings squeeze through the fence, fan around the ticket offices
    // and rejoin at the boarding gates.
    const north=approaches.map((road,i)=>{
        const side=i<4?-1:1,t=i%4-1.5;
        const wing=side<0?[
            [-8-.55*t,-95.85-.32*t],[-1.22+.6*t,-93.75],[-1.34+.6*t,-90],
            [-3.9+.72*t,-81],[-2.35+.59*t,-76],[-4.9+.35*t,-74+.42*t],
            [-11,-72+.3*t],[-14.8,-71.55+.43*t],[-18+.5*t,-70.6+.5*t],
            [-21.6+.73*t,-68.2],[-21.55+.8*t,-65],[-20+.62*t,-63-.35*t],
            [-16.89+.65*t,-60-.5*t],[-15.1+.69*t,-57],[-14.1+.72*t,-52],
            [-14+.7*t,-37],[-14.5+.72*t,-26],[-14.9+.55*t,-22],[-12.98+.61*t,-19-.56*t]
        ]:[
            [7.64+.57*t,-99.38+.26*t],[5.55+.65*t,-97.7+.4*t],[2.3+.6*t,-95],
            [1.4+.6*t,-90],[1.7+.8*t,-81],[1.5+.87*t,-76],
            [4+.7*t,-74.45-.23*t],[8.75+.67*t,-72.25-.65*t],[10+.65*t,-67.3],
            [14.4+.4*t,-65.73],[13.35+.15*t,-60],[12.75+.38*t,-56],
            [12.6+.53*t,-50],[12.55+.48*t,-44],[13.81+.9*t,-40],
            [14.3+1.15*t,-27],[12+1.1*t,-21+.65*t]
        ];
        const path=floor([...road,...wing,[side*5,-17.9-side*.77*t],[side*2.35+.77*t,-15],
            [side*1.17+.52*t,-12],[side*.77+.38*t,-7],[0,0]]);
        for(const [j,x,z] of bends[i]) path[j]=[x,0,z];
        return path;
    });

    // Reach the sides of the boarding hall behind the ticket readers.
    const hall=(side,t)=>[
        [side*(29+.3*t),-7+.82*t],[side*(21+.37*t),-4+.73*t],
        [side*12,.53*t],[side*6,.62+.24*t],[0,0]
    ];
    const west=tracks(8,t=>{
        // Enter behind the customs shed and the container yard, out of sight
        // of defenders on the long west road.
        const fork=t<0?[
            [-151.76-.88*t,-40],[-152-.9*t,-30],[-149-.8*t,-23.4+1.2*t],
            [-138,-19+1.35*t],[-121,-17.75+1.17*t],[-109,-9.52+1.6*t]
        ]:[
            [-156,32.73+.9*t],[-136,32.45+.95*t],[-128,31.86+.98*t],
            [-115,27+.97*t],[-109+1.02*t,20],[-108+1.02*t,4],[-104+1.01*t,-5+t]
        ];
        return floor([...fork,[-96,-8+.78*t],[-83,-8+.74*t],[-68,-7+.92*t],
            [-56,-6+.71*t],[-42,-7.5+.85*t],...hall(-1,t)]);
    });
    const east=tracks(8,t=>{
        // Feed both sides of the ferry exchange before the exposed arcade.
        const fork=t<0?[
            [172+.98*t,-38],[171.8+.9*t,-30],[169+.9*t,-26+.8*t],[163,-24.5+.85*t]
        ]:[
            [164.4-.94*t,-3],[164.1-.95*t,-16],[162-.92*t,-21+.64*t],[158,-23.7+.91*t]
        ];
        return floor([...fork,[153,-24.32+.8*t],
            [130,-25.46+.75*t],[115,-25.46+.75*t],[96,-24+.78*t],
            [83,-24+.74*t],[66,-24.38+.7*t],[54,-24+.77*t],[38,-24.13+.87*t],
            [34+.85*t,-22+.7*t],[32.1+.85*t,-16+.56*t],...hall(1,t)]);
    });

    // B1 freight tunnels feed separate ramps. The landings are 17 m apart
    // along Z, with a 6 m rise and no vertical jump at either end.
    const basement=[-1,1].flatMap(side=>tracks(4,t=>{
        const x=side<0?-80:40, ramp=side*72+.95*t, u=side*t;
        return [
            [x+1.1*t,-6,-110],[x+1.04*t,-6,-61],[x+2+.95*t,-6,-55.5],
            [x+5+.94*t,-6,-52-t],[ramp,-6,-50-t],[ramp,-6,-47],[ramp,0,-30],
            ...floor([[side*70+t,-26+.91*u],[side*66,-22.1+1.05*u],
                [side*54,-21.9+1.01*u],[side*38,-21.8+1.07*u],
                [side*32.4+t,-19+.82*u],[side*30.8+.96*t,-15+.8*u],...hall(side,u)])
        ];
    }));
    return [north,west,east,basement];
}
