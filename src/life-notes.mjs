import {table} from './followup-notes.mjs';
const local=(key,name,description)=>['@/experiments/'+key+'/index.html',name,description];

export const life={
  evolution:{
    body:`<h3>Can better moves run in the family?</h3>
      <p>Choose berries in patches and jump to step 12. The two groups have made identical moves. At step 120, compare the totals. Try <strong>Copy exactly</strong> to see whether a group can improve without new mutations.</p>
      <p>Each forager scores four directions. It gives points for a berry one step away, for berries around that spot and for continuing straight. A negative weight makes a feature less attractive. After each harvest, every offspring inherits those three weights from one parent.</p>
      ${table(['Patches · inheritance','Selection','Random parents'],[['Mutate one weight','1,215.1','641.9'],['Copy exactly','1,199.3','597.3']])}
      <p>These are mean berry totals across eight starts and ten generations. Selection won every pair here. Even with exact copying, the first generation already has a mix of helpful and unhelpful weights. The available senses and moves stay fixed throughout.</p>`,
    refs:[
      ['https://arxiv.org/abs/2302.09334','Evolution in a continuous world','Hamon and colleagues study evolving agents in a shared world that keeps changing. Our fields start fresh each generation to compare equal harvest opportunities.'],
      local('ecosystem','Island food web','Watch the next generation inherit a habitat that earlier animals have already grazed.'),
      local('language','Signal game','See choices change through feedback within a lifetime.')
    ]
  },
  language:{
    body:`<h3>Does a circle always mean the same thing?</h3>
      <p>Jump to step 48 and follow the mint line from the circle to a white symbol. Switch from Set 1 to Set 2. The preferred symbol changes from × to +, yet both groups are equally good at guessing.</p>
      <p>Six senders and six listeners play in random pairs. The sender sees a shape. The listener sees only a symbol. Each records points for its own choices, and the only feedback is whether the guess was right. Each player explores at random 9% of the time.</p>
      ${table(['At step 48','Expected next match'],[['Clear signal with feedback','88.54%'],['Clear signal without feedback','33.33%'],['Random replacement with feedback','33.33%']])}
      <p>With intact signals and feedback, eight starts produced five different codes. All reached the same expected accuracy. The hit rate counts earlier guesses too, including mistakes while the players learned. This game supplies three shapes and three symbols. It tests shared meanings for single signals, with no grammar.</p>`,
    refs:[
      ['https://arxiv.org/abs/1703.04908','How agents build a shared language','Mordatch and Abbeel study how agents combine signals to reach goals. Here a single symbol has to carry the message.'],
      local('collective','Maze messengers','Keep the meaning of each message fixed and test what happens when scouts cannot share it.'),
      local('evolution','Forager race','Compare learning by feedback with passing a successful rule to offspring.')
    ]
  },
  ecosystem:{
    body:`<h3>What happens when hunters reach fresh ground?</h3>
      <p>Start with Set 1 and grass returning after four steps. The first pink hunter reaches the right side on step 17. Jump to step 144 and seal the crossing. The grazer count rises from 119 in the connected habitats to 520 with the wall.</p>
      <p>Hunters prefer neighbouring grazers. Grazers prefer fresh grass. A successful meal brings an animal closer to reproducing. Six missed meals kill a hunter and five kill a grazer. Watch the two curves to see how a change in the food supply can travel up the chain.</p>
      ${table(['Grass returns','Runs with a crossing','Mean hunters alive'],[['4 steps','8 of 8','41.9'],['8 steps','5 of 8','15.5'],['16 steps','1 of 8','0']])}
      <p>Each row covers eight starts with the narrow crossing open for 144 steps. A crossing counts even if the hunter dies later. The curves show fluctuations during this window. Longer runs would be needed to establish a repeating cycle.</p>`,
    refs:[
      ['https://ccl.northwestern.edu/netlogo/models/WolfSheepPredation','Wolf Sheep Predation','The NetLogo model explores how grass regrowth changes predator and prey populations. Here a divider lets us track migration too.'],
      local('evolution','Forager race','Keep the amount of food fixed each generation and change how movement rules spread.'),
      local('civilisation','Trading posts','Follow a second resource shortage in a world where neighbours can exchange supplies.')
    ]
  },
  collective:{
    body:`<h3>When does one scout know enough?</h3>
      <p>Choose 48 scouts and Set 1. By step 21 the group has crossed all 38 passages on the route between the white rings. It takes until step 49 for one notebook to contain them all. Try <strong>Repeat in silence</strong> to replay the same walks without exchanging notes.</p>
      <p>Each scout sees only the doors in its room. It picks one at random, avoiding an immediate return when possible. Scouts meeting in pairs copy all the passages in each other’s notebooks. The mint line shows which parts of the route one best notebook contains.</p>
      ${table(['Scouts','Group saw all','One complete map','In silence'],[['48','8 of 8','8 of 8','0 of 8'],['24','7 of 8','2 of 8','0 of 8'],['12','4 of 8','1 of 8','0 of 8']])}
      <p>The table counts successes by step 160 across eight mazes. Only the scorer knows the correct route. Success means one scout has recorded enough passages to trace it. The scouts share room names, copy instantly and never consult the map to steer.</p>`,
    refs:[
      ['https://arxiv.org/abs/2605.07637','Local communication for pathfinding','Vyaltsev and colleagues study learned communication in multi-agent pathfinding. Our scouts use a fixed exchange rule so we can hold their movements constant.'],
      local('maze','Wave maze','Try a different route finder that spreads a wave through open passages.'),
      local('language','Signal game','Ask whether the participants can learn the meaning of their messages.')
    ]
  },
  civilisation:{
    body:`<h3>How far should an offer travel?</h3>
      <p>At step 48 compare next-door offers with offers reaching five steps. Choose <strong>Mix the two crops</strong> and watch the left map brighten. More villages can now trade without sending a message far.</p>
      <p>A village keeps one unit of its own harvest and offers a second for the missing ingredient. Each pair makes two meals. Villages prefer their previous partner, then the nearest available offer. A lottery breaks ties.</p>
      ${table(['Farms and weather','Next door','Five steps'],[['Separate, equal chances','11.51%','50.32%'],['Mixed, equal chances','60.72%','75.29%'],['Separate, drought','4.52%','21.53%'],['Mixed, drought','25.52%','27.69%']])}
      <p>These are shares of all possible meals across eight starts, with one possible meal per village per day. When farms are mixed and the gold crop is scarce, wider offers help little. The model gives villages a willingness to trade and a fixed exchange rate. It tests partner access under those assumptions.</p>`,
    refs:[
      ['https://arxiv.org/abs/2205.06760','Learning to barter','Johanson and colleagues study agents that learn production, consumption and trading choices. Our villages follow an explicit one-for-one exchange rule.'],
      local('collective','Maze messengers','Explore how the chance to exchange information changes what one scout can achieve.'),
      local('ecosystem','Island food web','Change the supply of grass and see what happens to the populations that depend on it.')
    ]
  }
};
