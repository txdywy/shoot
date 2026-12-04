// Team/number is one representative uniform, not necessarily every title uniform.
// Official contest record: https://www.nba.com/news/history-3-point-contest
// Selected team records: https://www.nba.com/kings/history-peja-stojakovic
// Utah 2016–17 media guide, "All-Time Jazz Players" (Hornacek #14):
// https://ak-static-int.nba.com/wp-content/uploads/sites/3/2016/10/2016-17-Media-Guide-Jazz.pdf
// Uniform colors are original, approximate visual cues (no logos).
export const TEAM_PALETTES = {
  SAC: ['KINGS', '#4e2c82', '#b6b7bf', '#ffffff'],
  UTA: ['JAZZ', '#52317a', '#8cbec4', '#ffffff'],
  SEA: ['SONICS', '#086445', '#ffc928', '#ffdf63'],
  CHI: ['BULLS', '#b91f3e', '#111111', '#ffffff'],
  CLE90: ['CAVALIERS', '#e65c2d', '#27558a', '#ffffff'],
  MIA90: ['HEAT', '#a31e2d', '#f15a26', '#ffffff'],
  WSB: ['BULLETS', '#164680', '#eb3b45', '#ffffff'],
  DEN: ['NUGGETS', '#207aaa', '#ffce4a', '#ffffff'],
  PHX: ['SUNS', '#392268', '#ef622a', '#ffffff'],
  TOR: ['RAPTORS', '#b61533', '#15131e', '#ffffff'],
  MIA: ['HEAT', '#941b37', '#ffb53d', '#ffffff'],
  BOS: ['CELTICS', '#08734c', '#ffffff', '#ffffff'],
  MIN12: ['TIMBERWOLVES', '#173b74', '#a5c7d5', '#ffffff'],
  MIN22: ['TIMBERWOLVES', '#101e36', '#7bc941', '#ffffff'],
  CLE: ['CAVALIERS', '#681926', '#ffb72c', '#ffcf75'],
  SAS: ['SPURS', '#1b1e24', '#c1c6ca', '#ffffff'],
  HOU: ['ROCKETS', '#b91839', '#d9dbdf', '#ffffff'],
  HOU90: ['ROCKETS', '#b31d31', '#ffcf45', '#ffffff'],
  BKN: ['NETS', '#222326', '#d9d9dd', '#ffffff'],
  GSW90: ['WARRIORS', '#12539c', '#ffc13b', '#ffdd69'],
  NJN: ['NETS', '#214676', '#e7394d', '#ffffff'],
  ATL: ['HAWKS', '#27335b', '#eb3752', '#ffffff'],
  LAC: ['CLIPPERS', '#ab163d', '#1765ad', '#ffffff'],
  ORL: ['MAGIC', '#086bb4', '#c5ceda', '#ffffff'],
  DAL: ['MAVERICKS', '#195388', '#b8c5d1', '#ffffff'],
  OKC: ['THUNDER', '#086d9c', '#fb6636', '#ffffff'],
};

export const LEGACY_ROSTER_META = {
  curry: ['GSW', 2020, [2015, 2021], {2015:'GSW', 2021:'GSW'}],
  klay: ['GSW', 2015, [2016]],
  allen: ['SEA', 2004, [2001], {2001:'MIL'}],
  miller: ['IND', 1997, []],
  bird: ['BOS', 1987, [1986, 1987, 1988]],
  dirk: ['DAL', 2005, [2006]],
  lillard: ['POR', 2022, [2023, 2024, 2026], {2023:'POR', 2024:'MIL', 2026:'POR'}],
  jordan: ['CHI', 1996, []],
  kobe: ['LAL', 2008, []],
  lebron: ['LAL', 2019, []],
};

export function seasonEra(year) {
  if (year < 2000) return 'classic';
  if (year < 2010) return '2000s';
  if (year < 2020) return '2010s';
  return '2020s';
}

// [id, Chinese name, English name, palette, actual NBA team code, uniform season start,
// number, height cm, title years, trait, style, modeled fill/target/window/noise/arc/release/hotspot/AI,
// accent skin, shootHand, aliases]. All attributes describing aim, timing, technique and AI are game estimates.
export const HISTORICAL_SHOOTERS = [
  ['peja','佩贾·斯托贾科维奇','Peja Stojaković','SAC','SAC',2002,'16',208,[2002,2003],'pure','高出手、长随球，站稳后节奏很整齐。',[.62,.84,127,.34,49,2.73,3,.63],'#c38e70','right',['佩贾','斯托贾科维奇','斯托亚科维奇','斯杜加科维奇','Peja Stojakovic']],
  ['hornacek','杰夫·霍纳塞克','Jeff Hornacek','UTA','UTA',1997,'14',193,[1998,2000],'money','起跳不高、抬球紧凑，偏爱稳定空位。',[.56,.81,125,.36,47,2.43,1,.62],'#bd8f72','right',['霍纳塞克','霍纳赛克','何纳塞克','Jeff Hornacek']],
  ['ellis','戴尔·埃利斯','Dale Ellis','SEA','SEA',1988,'3',201,[1989],'deep','接球上提果断，远投仍保留熟悉的节奏。',[.59,.87,113,.50,46,2.65,1,.58],'#8e5c44'],
  ['hodges','克雷格·霍奇斯','Craig Hodges','CHI','CHI',1991,'14',188,[1990,1991,1992],'streak','节奏短，连续找到出手点后更稳定。',[.54,.82,122,.43,48,2.40,2,.62],'#885941'],
  ['price','马克·普莱斯','Mark Price','CLE90','CLE',1993,'25',183,[1993,1994],'pure','小幅起跳，出手快，容易重复同一节拍。',[.52,.81,124,.38,48,2.31,2,.62],'#bd8c72'],
  ['rice','格伦·莱斯','Glen Rice','MIA90','MIA',1994,'41',203,[1995],'money','比较慢地抬球，高点附近稳稳拨腕。',[.66,.88,118,.45,47,2.70,3,.59],'#9f694b'],
  ['legler','蒂姆·莱格勒','Tim Legler','WSB','WSB',1995,'23',193,[1996],'pure','双脚站稳后升起，较宽的时机适合练手。',[.59,.84,130,.39,48,2.49,4,.60],'#c89274'],
  ['kerr','史蒂夫·科尔','Steve Kerr','CHI','CHI',1996,'25',191,[1997],'pure','动作紧凑，轻跳和柔和手腕是他的节拍。',[.55,.81,131,.37,49,2.43,0,.61],'#cd9676'],
  ['lenard','沃尚·莱纳德','Voshon Lenard','DEN','DEN',2003,'1',193,[2004],'money','两侧接球上举顺畅，花球更稳。',[.60,.85,114,.47,46,2.48,1,.59],'#9d644a'],
  ['richardson','昆廷·理查德森','Quentin Richardson','PHX','PHX',2004,'3',198,[2005],'heat','带着明显下蹲起跳，连进后窗口放宽。',[.63,.86,112,.52,46,2.60,0,.57],'#a0674d'],
  ['kapono','贾森·卡波诺','Jason Kapono','TOR','TOR',2007,'24',203,[2007,2008],'pure','固定站姿和高随球，适合反复找同一出手点。',[.61,.86,132,.33,48,2.67,3,.62],'#c38d71'],
  ['cook','戴奎恩·库克','Daequan Cook','MIA','MIA',2008,'14',196,[2009],'streak','启动干脆，连中后更容易找准。',[.54,.81,113,.56,47,2.50,1,.57],'#9c6245'],
  ['pierce','保罗·皮尔斯','Paul Pierce','BOS','BOS',2009,'34',201,[2010],'killer','上举偏慢，轻微后仰，上一球没进也能稳住。',[.70,.88,114,.50,46,2.61,3,.58],'#966041'],
  ['jones','詹姆斯·琼斯','James Jones','MIA','MIA',2010,'22',203,[2011],'money','长臂后段拨球，花球节奏比普通球稳。',[.65,.87,122,.40,48,2.69,4,.58],'#9a6248'],
  ['love','凯文·乐福','Kevin Love','MIN12','MIN',2011,'42',203,[2012],'power','上举扎实，不急着抢出手，超远也能保持力度。',[.67,.89,117,.46,48,2.65,2,.57],'#c28f72'],
  ['kyrie','凯里·欧文','Kyrie Irving','CLE','CLE',2012,'2',188,[2013],'clutch','脚步轻，抬球流畅，倒计时阶段更沉稳。',[.57,.84,116,.49,49,2.41,2,.60],'#a5684f'],
  ['belinelli','马科·贝里内利','Marco Belinelli','SAS','SAS',2013,'3',196,[2014],'killer','略带侧倾的跳投，偏差后更容易找回节奏。',[.61,.86,115,.49,48,2.56,3,.58],'#bf8d71'],
  ['gordon','埃里克·戈登','Eric Gordon','HOU','HOU',2016,'10',191,[2017],'deep','动作短、释放快，超远也不用改变太多节拍。',[.55,.82,114,.51,45,2.40,1,.59],'#a66a4c'],
  ['booker','德文·布克','Devin Booker','PHX','PHX',2017,'1',198,[2018],'streak','接球连贯，球举到眉额附近才离手。',[.61,.86,121,.45,47,2.60,3,.62],'#b07b5e'],
  ['harris','乔·哈里斯','Joe Harris','BKN','BKN',2018,'12',198,[2019],'pure','站稳、抬球、拨腕，动作接近固定节拍。',[.60,.83,128,.37,48,2.57,0,.61],'#c69a7f'],
  ['hield','巴迪·希尔德','Buddy Hield','SAC','SAC',2019,'24',193,[2020],'heat','早出手加高弧线，越投越有节奏。',[.55,.82,120,.45,50,2.48,1,.62],'#9c6245'],
  ['towns','卡尔-安东尼·唐斯','Karl-Anthony Towns','MIN22','MIN',2021,'32',213,[2022],'power','大个子高出手，举球较慢，能轻松覆盖超远点。',[.72,.89,114,.49,48,2.87,2,.58],'#a96b52'],
  ['herro','泰勒·希罗','Tyler Herro','MIA','MIA',2024,'14',196,[2025],'clutch','起球顺滑、弧线高，收尾阶段更稳。',[.58,.84,118,.47,49,2.53,3,.60],'#bc896e'],
  ['mullin','克里斯·穆林','Chris Mullin','GSW90','GSW',1991,'17',201,[],'pure','左手上举紧凑，身体起伏小，时机宽。',[.57,.83,127,.37,48,2.59,1,.60],'#c69677','left'],
  ['petrovic','德拉岑·彼得罗维奇','Dražen Petrović','NJN','NJN',1992,'3',196,[],'heat','快速提球、随球干净，连中后更稳定。',[.53,.83,120,.43,48,2.54,2,.60],'#bc896c','right',['德拉任·彼得罗维奇','Drazen Petrovic']],
  ['nash','史蒂夫·纳什','Steve Nash','PHX','PHX',2005,'13',191,[],'pure','灵巧的轻跳、柔和抛物线，节奏好找。',[.54,.80,127,.38,50,2.42,2,.60],'#c79574'],
  ['korver','凯尔·科沃尔','Kyle Korver','ATL','ATL',2014,'26',201,[],'streak','接球即举、立住随球，连续出手非常整齐。',[.54,.83,126,.35,49,2.63,0,.61],'#c9987b'],
  ['redick','J.J. 雷迪克','J.J. Redick','LAC','LAC',2015,'4',193,[],'money','先移脚后举球，出手手腕利落，花球更稳定。',[.52,.82,122,.42,48,2.46,3,.59],'#c58e71','right',['JJ Redick','雷迪克']],
  ['scott','丹尼斯·斯科特','Dennis Scott','ORL','ORL',1995,'3',203,[],'deep','两侧接球直接拔起，游戏中偏向远投。',[.59,.85,119,.45,47,2.66,0,.59],'#a0664a','right',['3D','Dennis Scott']],
  ['horry','罗伯特·霍里','Robert Horry','HOU90','HOU',1994,'25',206,[],'clutch','大幅抬球、高出手，短时倒计时是他的强项。',[.68,.89,110,.57,46,2.74,4,.55],'#a87050','right',['大心脏霍里','Big Shot Rob']],
  ['terry','杰森·特里','Jason Terry','DAL','DAL',2010,'31',188,[],'heat','回合流畅，出手稍快，找到手感后更稳定。',[.54,.82,116,.48,47,2.39,1,.58],'#a16b4e','right',['喷气机','JET']],
  ['durant','凯文·杜兰特','Kevin Durant','OKC','OKC',2013,'35',211,[],'pure','手臂长、抬点高，动作舒展，不用抢着松手。',[.66,.88,121,.40,48,2.91,2,.61],'#986245','right',['KD']],
  ['harden','詹姆斯·哈登','James Harden','HOU','HOU',2018,'13',196,[],'deep','左手单段出手、稍带后仰，超远也保留节奏。',[.60,.84,114,.48,48,2.51,3,.59],'#a66a4b','left',['大胡子']],
];

// Championship affiliations differ from the chosen jersey for some multi-team players.
export const CONTEST_TEAMS = {
  kapono: {2007:'MIA', 2008:'TOR'},
};
