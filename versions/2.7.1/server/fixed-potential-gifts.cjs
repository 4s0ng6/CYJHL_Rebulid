const {item:items,drop:drops}=require('./config/tables.json');
const raw=require('./config/battle-config.json').tables;
const texts=require('./config/skills-extra.json').text;
const inventory=require('./gameplay-inventory.cjs');

// Reviewed current original item text, not a runtime prose parser. Every entry
// promises exactly one fixed potential reward. Only 4108 also has a matching
// original drop row. New/mutated drop rows require review before text fallback.
const contracts=Object.freeze([
  {"id":3112,"data1":3112,"nameID":32112,"descriptionID":37112,"name":"桂花月饼","description":"桂花馅的月饼,食用后可获得4000潜能.","quantity":4000},
  {"id":3129,"data1":3129,"nameID":32129,"descriptionID":37129,"name":"西洋鬼节糖果","description":"好吃的糖果,使用后可以获得5000点潜能！！","quantity":5000},
  {"id":4108,"data1":1200,"nameID":33108,"descriptionID":38108,"name":"千年灵芝","description":"千年长成的灵芝,食用可以提升身体潜能,增加潜能5000点","quantity":5000,"drop":1200},
  {"id":4312,"data1":4312,"nameID":33312,"descriptionID":38312,"name":"五仁元宵","description":"五仁馅的元宵,食用后可增加15000点潜能.","quantity":15000},
  {"id":4331,"data1":4331,"nameID":33331,"descriptionID":38331,"name":"芝麻元宵","description":"芝麻馅的元宵,食用后可获得1W潜能.","quantity":10000},
  {"id":4332,"data1":4332,"nameID":33332,"descriptionID":38332,"name":"桂花元宵","description":"桂花馅的元宵,食用后可获得2W潜能.","quantity":20000},
  {"id":4434,"data1":4434,"nameID":33434,"descriptionID":38434,"name":"血菩提","description":"沾染上了人血结出的菩提子,吃下去能让人功力大增,获得3000点潜能.","quantity":3000},
  {"id":4438,"data1":4438,"nameID":33438,"descriptionID":38438,"name":"百年灵芝","description":"百年灵芝,吃下去获得1500点潜能.","quantity":1500},
  {"id":4595,"data1":4595,"nameID":33595,"descriptionID":38595,"name":"20w潜能包","description":"潜能礼包,使用后可以获得200000潜能","quantity":200000},
  {"id":4596,"data1":4596,"nameID":33596,"descriptionID":38596,"name":"600000潜能大礼包","description":"潜能礼包,使用后可以获得600000潜能","quantity":600000},
  {"id":4597,"data1":4597,"nameID":33597,"descriptionID":38597,"name":"1500000潜能大礼包","description":"潜能礼包,使用后可以获得1500000潜能","quantity":1500000},
  {"id":4598,"data1":4598,"nameID":33598,"descriptionID":38598,"name":"2250000潜能大礼包","description":"潜能礼包,使用后可以获得2250000潜能","quantity":2250000},
  {"id":6191,"data1":6191,"nameID":2101414,"descriptionID":2301414,"name":"一小袋灵芝","description":"彩蛋活动礼包,内含：潜能*5000","quantity":5000},
  {"id":6201,"data1":6201,"nameID":2101424,"descriptionID":2301424,"name":"一袋灵芝","description":"彩蛋活动礼包,内含：潜能*10000","quantity":10000},
  {"id":6208,"data1":6208,"nameID":2101431,"descriptionID":2301431,"name":"一大袋灵芝","description":"彩蛋活动礼包,内含：潜能*20000","quantity":20000},
  {"id":6249,"data1":6249,"nameID":2101472,"descriptionID":2301472,"name":"潜能秘药","description":"使用后可获得潜能*300000","quantity":300000},
  {"id":6259,"data1":6259,"nameID":2101482,"descriptionID":2301482,"name":"蛋黄鲜肉粽子","description":"使用后可以获得潜能*50000","quantity":50000},
  {"id":6594,"data1":6594,"nameID":2101817,"descriptionID":2301817,"name":"金穗天玑宝箱","description":"秋日活动宝箱,使用后可以获得：50000潜能","quantity":50000},
  {"id":6600,"data1":6600,"nameID":2101823,"descriptionID":2301823,"name":"金穗天相宝箱","description":"秋日活动宝箱,使用后可以获得：100000潜能","quantity":100000},
  {"id":6853,"data1":6853,"nameID":2102076,"descriptionID":2302076,"name":"十万潜能礼包","description":"使用后可获得：潜能*10万","quantity":100000},
  {"id":6854,"data1":6854,"nameID":2102077,"descriptionID":2302077,"name":"十万潜能礼包","description":"使用后可获得：潜能*10万","quantity":100000},
  {"id":6972,"data1":6972,"nameID":2102195,"descriptionID":2302195,"name":"一束康乃馨","description":"使用后可获得：潜能*10万","quantity":100000},
  {"id":7035,"data1":7035,"nameID":2102258,"descriptionID":2302258,"name":"谢礼:潜能*1000","description":"使用后可获得:潜能*1000","quantity":1000},
  {"id":7036,"data1":7036,"nameID":2102259,"descriptionID":2302259,"name":"谢礼:潜能*10000","description":"使用后可获得:潜能*10000","quantity":10000},
  {"id":7037,"data1":7037,"nameID":2102260,"descriptionID":2302260,"name":"谢礼:潜能*20000","description":"使用后可获得:潜能*20000","quantity":20000},
  {"id":7400,"data1":7400,"nameID":2102623,"descriptionID":2302623,"name":"潜能大包","description":"潜能小包,打开可获得5000潜能","quantity":5000},
  {"id":7409,"data1":7402,"nameID":2102632,"descriptionID":2302632,"name":"碎星星","description":"天上亮晶晶,湖中碎星星.七夕特殊道具,打开能获得520潜能.","quantity":520},
  {"id":7506,"data1":7506,"nameID":2102729,"descriptionID":2302729,"name":"潜能小包","description":"使用后可获得潜能*1000","quantity":1000},
  {"id":7507,"data1":7507,"nameID":2102730,"descriptionID":2302730,"name":"潜能中包","description":"使用后可获得潜能*2000","quantity":2000},
  {"id":7508,"data1":7508,"nameID":2102731,"descriptionID":2302731,"name":"20000潜能营业礼","description":"初级建筑的营业礼,使用后可获得20000潜能","quantity":20000},
  {"id":7509,"data1":7509,"nameID":2102732,"descriptionID":2302732,"name":"25000潜能营业礼","description":"Lv2级建筑的营业礼,使用后可获得25000潜能","quantity":25000},
  {"id":7510,"data1":7510,"nameID":2102733,"descriptionID":2302733,"name":"30000潜能营业礼","description":"Lv3级建筑的营业礼,使用后可获得30000潜能","quantity":30000},
  {"id":7511,"data1":7511,"nameID":2102734,"descriptionID":2302734,"name":"35000潜能营业礼","description":"Lv4级建筑的营业礼,使用后可获得35000潜能","quantity":35000},
  {"id":7512,"data1":7512,"nameID":2102735,"descriptionID":2302735,"name":"40000潜能营业礼","description":"Lv5级建筑的营业礼,使用后可获得40000潜能","quantity":40000},
  {"id":7549,"data1":7549,"nameID":2102772,"descriptionID":2302772,"name":"10w潜能","description":"使用后可获得：潜能*100000","quantity":100000},
  {"id":7610,"data1":7610,"nameID":2102833,"descriptionID":2302833,"name":"潜能*5000","description":"使用后可获得：潜能*5000","quantity":5000},
  {"id":7664,"data1":7664,"nameID":2102887,"descriptionID":2302887,"name":"碎花瓣","description":"活动道具,打开后可获得：潜能*666","quantity":666},
  {"id":7673,"data1":7673,"nameID":2102896,"descriptionID":2302896,"name":"潜能*666","description":"打开后可获得：潜能*666","quantity":666},
  {"id":7707,"data1":7707,"nameID":2102930,"descriptionID":2302930,"name":"神秘女子潜能包","description":"打开可获得10w潜能","quantity":100000},
  {"id":7779,"data1":7779,"nameID":2103002,"descriptionID":2303002,"name":"潜能鱼","description":"可获得潜能*666","quantity":666},
  {"id":7835,"data1":7835,"nameID":2103058,"descriptionID":2303058,"name":"凌风潜能包","description":"凌风潜能包,打开可获得20W潜能","quantity":200000},
  {"id":7876,"data1":7876,"nameID":2103099,"descriptionID":2303099,"name":"潜能*777","description":"打开后可获得：潜能*777","quantity":777},
  {"id":7887,"data1":7887,"nameID":2103110,"descriptionID":2303110,"name":"潜能*2500","description":"使用后可获得：潜能*2500","quantity":2500},
  {"id":7888,"data1":7888,"nameID":2103111,"descriptionID":2303111,"name":"777潜能鱼","description":"可获得潜能*777","quantity":777},
  {"id":8101,"data1":8101,"nameID":2103324,"descriptionID":2303324,"name":"555潜能鱼","description":"可获得潜能*555","quantity":555},
  {"id":8106,"data1":8106,"nameID":2103329,"descriptionID":2303329,"name":"风干火腿","description":"盐渍后风干的火腿,肉色红润,香气扑鼻,肥而不腻.食用后可增加3000点潜能.","quantity":3000},
  {"id":8115,"data1":8115,"nameID":2103337,"descriptionID":2303337,"name":"猕猴桃","description":"好吃的猕猴桃,食用后可得到2000潜能.","quantity":2000},
  {"id":8207,"data1":8207,"nameID":2103430,"descriptionID":2303430,"name":"5w潜能包","description":"使用后获得5w潜能","quantity":50000},
  {"id":8208,"data1":8208,"nameID":2103431,"descriptionID":2303431,"name":"1w潜能包","description":"使用后获得1w潜能","quantity":10000},
  {"id":8969,"data1":8969,"nameID":2104192,"descriptionID":2304192,"name":"潜能*555","description":"使用后,可获得潜能*555","quantity":555},
  {"id":8970,"data1":8970,"nameID":2104193,"descriptionID":2304193,"name":"潜能*5555","description":"使用后,可获得潜能*5555","quantity":5555},
  {"id":9008,"data1":9008,"nameID":2104231,"descriptionID":2304231,"name":"500000潜能礼包","description":"打开可获得500000潜能","quantity":500000},
  {"id":9307,"data1":9307,"nameID":2104530,"descriptionID":2304530,"name":"武学大赛10万潜能包","description":"武学大赛10万潜能包","quantity":100000},
  {"id":9480,"data1":9480,"nameID":2104703,"descriptionID":2304703,"name":"大山楂丸","description":"使用后可获得潜能*25000","quantity":25000},
  {"id":9595,"data1":9595,"nameID":2104818,"descriptionID":2304818,"name":"寒潭白鱼","description":"可获得潜能*500","quantity":500},
  {"id":9692,"data1":9692,"nameID":2104915,"descriptionID":2304915,"name":"100万潜能","description":"开启后，可以获得1000000潜能","quantity":1000000},
  {"id":9697,"data1":9696,"nameID":2104920,"descriptionID":2304920,"name":"武痴头陀潜能包","description":"打开可获得10w潜能","quantity":100000},
  {"id":9718,"data1":9718,"nameID":2104941,"descriptionID":2304941,"name":"潜能*600000","description":"使用后可获得潜能*600000    ","quantity":600000},
  {"id":9788,"data1":9788,"nameID":2105011,"descriptionID":2305011,"name":"暮春潜能鱼","description":"可获得潜能*500","quantity":500},
  {"id":9826,"data1":9826,"nameID":2105049,"descriptionID":2305049,"name":"仲夏潜能鱼","description":"可获得潜能*500","quantity":500},
  {"id":9835,"data1":9835,"nameID":2105058,"descriptionID":2305058,"name":"清香的白米粽","description":"散发着清甜香气的白米粽子，使用后可获得5000潜能","quantity":5000},
  {"id":9848,"data1":9848,"nameID":2105071,"descriptionID":2305071,"name":"零添加有机鲜棕","description":"回归本真，从源头把控，天然零添加的有机鲜棕，使用后可获得10000潜能","quantity":10000},
  {"id":9849,"data1":9849,"nameID":2105072,"descriptionID":2305072,"name":"十全大补粽","description":"臻选十种补气养生食材，取其精华包成的粽子，使用后可获得50000潜能","quantity":50000},
  {"id":9850,"data1":9850,"nameID":2105073,"descriptionID":2305073,"name":"黑暗料理至尊","description":"意外制作出的黑暗料理，但却是拥有至尊级美味的粽子，使用后可获得100000潜能","quantity":100000},
  {"id":9874,"data1":9874,"nameID":2105097,"descriptionID":2305097,"name":"一转潜能丹","description":"使用后可以获得1000潜能.","quantity":1000},
  {"id":9875,"data1":9875,"nameID":2105098,"descriptionID":2305098,"name":"九转潜能丹","description":"使用后可以获得100000潜能.","quantity":100000},
  {"id":9900,"data1":9900,"nameID":2105123,"descriptionID":2305123,"name":"奶油冰淇淋","description":"使用后可获得5000潜能","quantity":5000},
  {"id":9905,"data1":9905,"nameID":2105128,"descriptionID":2305128,"name":"抹茶冰淇淋","description":"使用后可获得10000潜能","quantity":10000},
  {"id":9906,"data1":9906,"nameID":2105129,"descriptionID":2305129,"name":"松露冰淇淋","description":"使用后可获得50000潜能","quantity":50000},
  {"id":9907,"data1":9907,"nameID":2105130,"descriptionID":2305130,"name":"车厘子冰淇淋","description":"使用后可获得100000潜能","quantity":100000},
  {"id":10006,"data1":10006,"nameID":2105229,"descriptionID":2305229,"name":"豪华五仁月饼","description":"五仁饱满，果料丰富，香脆可口，使用后可获得5000潜能","quantity":5000},
  {"id":10008,"data1":10008,"nameID":2105231,"descriptionID":2305231,"name":"鲜肉月饼","description":"皮薄馅嫩，肉汁丰富，咸香可口，使用后可获得10000潜能","quantity":10000},
  {"id":10009,"data1":10009,"nameID":2105232,"descriptionID":2305232,"name":"芋泥奶酪冰月饼","description":"冰凉芋泥，夹心奶酪，清新甜美，使用后可获得50000潜能","quantity":50000},
  {"id":10010,"data1":10010,"nameID":2105233,"descriptionID":2305233,"name":"古法手作特制月饼","description":"传统工艺，纯手工制，风味独特，使用后可获得100000潜能","quantity":100000},
  {"id":10022,"data1":10022,"nameID":2105245,"descriptionID":2305245,"name":"芝士奶酪球","description":"使用后可获得潜能*25000","quantity":25000},
  {"id":10023,"data1":10023,"nameID":2105246,"descriptionID":2305246,"name":"潜能*1000","description":"使用后可获得潜能*1000","quantity":1000},
  {"id":10027,"data1":10027,"nameID":2105250,"descriptionID":2305250,"name":"暮秋潜能鱼","description":"可获得潜能*500","quantity":500},
  {"id":10040,"data1":10040,"nameID":2105263,"descriptionID":2305263,"name":"潜能*12000","description":"使用后可获得潜能*12000","quantity":12000},
  {"id":10053,"data1":10053,"nameID":2105276,"descriptionID":2305276,"name":"初冬潜能鱼","description":"可获得潜能*500","quantity":500},
  {"id":10147,"data1":10147,"nameID":2105370,"descriptionID":2305370,"name":"第四届武林大会16进8胜利","description":"潜能*600000","quantity":600000,"data4":1},
  {"id":10148,"data1":10148,"nameID":2105371,"descriptionID":2305371,"name":"第四届武林大会16进8失败","description":"潜能*100000","quantity":100000,"data4":1},
  {"id":10149,"data1":10149,"nameID":2105372,"descriptionID":2305372,"name":"第四届武林大会8进4胜利","description":"潜能*700000","quantity":700000,"data4":1},
  {"id":10150,"data1":10150,"nameID":2105373,"descriptionID":2305373,"name":"第四届武林大会8进4失败","description":"潜能*100000","quantity":100000,"data4":1},
  {"id":10151,"data1":10151,"nameID":2105374,"descriptionID":2305374,"name":"第四届武林大会4进2胜利","description":"潜能*800000","quantity":800000,"data4":1},
  {"id":10152,"data1":10152,"nameID":2105375,"descriptionID":2305375,"name":"第四届武林大会4进2失败","description":"潜能*200000","quantity":200000,"data4":1},
  {"id":10154,"data1":10154,"nameID":2105377,"descriptionID":2305377,"name":"第四届武林大会决赛失败","description":"潜能*200000","quantity":200000,"data4":1},
  {"id":10215,"data1":10215,"nameID":2105438,"descriptionID":2305438,"name":"清汤元宵","description":"使用后可获得5000潜能","quantity":5000},
  {"id":10217,"data1":10217,"nameID":2105440,"descriptionID":2305440,"name":"桂花元宵","description":"使用后可获得10000潜能","quantity":10000},
  {"id":10218,"data1":10218,"nameID":2105441,"descriptionID":2305441,"name":"五彩元宵","description":"使用后可获得50000潜能","quantity":50000},
  {"id":10219,"data1":10219,"nameID":2105442,"descriptionID":2305442,"name":"水果元宵","description":"使用后可获得100000潜能","quantity":100000},
  {"id":10236,"data1":10236,"nameID":2105459,"descriptionID":2305459,"name":"专属红包","description":"熊猫人为少侠准备的专属红包,内含3000潜能.","quantity":3000,"data4":1},
  {"id":10240,"data1":10240,"nameID":2105463,"descriptionID":2305463,"name":"二锅头","description":"选用优质高粱发酵而成的好酒,香气芬芳,酒质醇厚.饮下可获得1000潜能.","quantity":1000,"data4":1},
  {"id":10241,"data1":10241,"nameID":2105464,"descriptionID":2305464,"name":"年糕","description":"选用优质糯米,多次捶打制成的传统小吃,洁白如霜,柔软爽滑,食用可获得2000潜能.","quantity":2000,"data4":1},
  {"id":10292,"data1":10292,"nameID":2105515,"descriptionID":2305515,"name":"趣味豆","description":"使用后可获得潜能*25000","quantity":25000},
  {"id":10334,"data1":10334,"nameID":2105557,"descriptionID":2305557,"name":"红豆沙青团","description":"使用后可获得5000潜能","quantity":5000},
  {"id":10336,"data1":10336,"nameID":2105559,"descriptionID":2305559,"name":"榨菜肉丝青团","description":"使用后可获得10000潜能","quantity":10000},
  {"id":10337,"data1":10337,"nameID":2105560,"descriptionID":2305560,"name":"咸蛋肉松青团","description":"使用后可获得50000潜能","quantity":50000},
  {"id":10338,"data1":10338,"nameID":2105561,"descriptionID":2305561,"name":"皮蛋豆腐青团","description":"使用后可获得100000潜能","quantity":100000},
  {"id":10376,"data1":10376,"nameID":2105599,"descriptionID":2305599,"name":"黄金潜能鱼","description":"可获得潜能*500","quantity":500},
  {"id":10397,"data1":10397,"nameID":2105620,"descriptionID":2305620,"name":"第五届武林大会32进16胜利","description":"潜能*500000","quantity":500000,"data4":1},
  {"id":10398,"data1":10398,"nameID":2105621,"descriptionID":2305621,"name":"第五届武林大会32进16失败","description":"潜能*100000","quantity":100000,"data4":1},
  {"id":10399,"data1":10399,"nameID":2105622,"descriptionID":2305622,"name":"第五届武林大会16进8胜利","description":"潜能*600000","quantity":600000,"data4":1},
  {"id":10400,"data1":10400,"nameID":2105623,"descriptionID":2305623,"name":"第五届武林大会16进8失败","description":"潜能*100000","quantity":100000,"data4":1},
  {"id":10401,"data1":10401,"nameID":2105624,"descriptionID":2305624,"name":"第五届武林大会8进4胜利","description":"潜能*700000","quantity":700000,"data4":1},
  {"id":10402,"data1":10402,"nameID":2105625,"descriptionID":2305625,"name":"第五届武林大会8进4失败","description":"潜能*100000","quantity":100000,"data4":1},
  {"id":10403,"data1":10403,"nameID":2105626,"descriptionID":2305626,"name":"第五届武林大会4进2胜利","description":"潜能*800000","quantity":800000,"data4":1},
  {"id":10440,"data1":10440,"nameID":2105663,"descriptionID":2305663,"name":"红豆糕","description":"使用后可获得5000潜能","quantity":5000},
  {"id":10442,"data1":10442,"nameID":2105665,"descriptionID":2305665,"name":"花生糕","description":"使用后可获得10000潜能","quantity":10000},
  {"id":10443,"data1":10443,"nameID":2105666,"descriptionID":2305666,"name":"绿豆糕","description":"使用后可获得50000潜能","quantity":50000},
  {"id":10444,"data1":10444,"nameID":2105667,"descriptionID":2305667,"name":"什锦豆糕","description":"使用后可获得100000潜能","quantity":100000},
  {"id":10561,"data1":10561,"nameID":2105784,"descriptionID":2305784,"name":"第2天","description":"潜能*5w","quantity":50000},
  {"id":10566,"data1":10566,"nameID":2105789,"descriptionID":2305789,"name":"第7天","description":"潜能*10w","quantity":100000},
  {"id":10579,"data1":10579,"nameID":2105802,"descriptionID":2305802,"name":"第六届武林大会32进16胜利","description":"潜能*500000","quantity":500000,"data4":1},
  {"id":10580,"data1":10580,"nameID":2105803,"descriptionID":2305803,"name":"第六届武林大会32进16失败","description":"潜能*100000","quantity":100000,"data4":1},
  {"id":10581,"data1":10581,"nameID":2105804,"descriptionID":2305804,"name":"第六届武林大会16进8胜利","description":"潜能*600000","quantity":600000,"data4":1},
  {"id":10582,"data1":10582,"nameID":2105805,"descriptionID":2305805,"name":"第六届武林大会16进8失败","description":"潜能*100000","quantity":100000,"data4":1},
  {"id":10583,"data1":10583,"nameID":2105806,"descriptionID":2305806,"name":"第六届武林大会8进4胜利","description":"潜能*700000","quantity":700000,"data4":1},
  {"id":10584,"data1":10584,"nameID":2105807,"descriptionID":2305807,"name":"第六届武林大会8进4失败","description":"潜能*100000","quantity":100000,"data4":1},
  {"id":10585,"data1":10585,"nameID":2105808,"descriptionID":2305808,"name":"第六届武林大会4进2胜利","description":"潜能*800000","quantity":800000,"data4":1},
  {"id":10600,"data1":10600,"nameID":2105823,"descriptionID":2305823,"name":"红豆桂花糕","description":"使用后可获得5000潜能","quantity":5000},
  {"id":10602,"data1":10602,"nameID":2105825,"descriptionID":2305825,"name":"芝麻核桃桂花糕","description":"使用后可获得10000潜能","quantity":10000},
  {"id":10603,"data1":10603,"nameID":2105826,"descriptionID":2305826,"name":"肉松桂花糕","description":"使用后可获得50000潜能","quantity":50000},
  {"id":10604,"data1":10604,"nameID":2105827,"descriptionID":2305827,"name":"梅菜桂花糕","description":"使用后可获得100000潜能","quantity":100000},
  {"id":10705,"data1":10705,"nameID":2105928,"descriptionID":2305928,"name":"潜能*200万","description":"打开后可获得潜能*200万","quantity":2000000},
  {"id":10723,"data1":10723,"nameID":2105946,"descriptionID":2305946,"name":"红豆沙年糕","description":"使用后可获得潜能*5000","quantity":5000},
  {"id":10725,"data1":10725,"nameID":2105948,"descriptionID":2305948,"name":"榨菜肉丝年糕","description":"使用后可获得潜能*10000","quantity":10000},
  {"id":10726,"data1":10726,"nameID":2105949,"descriptionID":2305949,"name":"咸蛋肉松年糕","description":"使用后可获得潜能*50000","quantity":50000},
  {"id":10727,"data1":10727,"nameID":2105950,"descriptionID":2305950,"name":"皮蛋豆腐年糕","description":"使用后可获得潜能*100000","quantity":100000},
  {"id":10759,"data1":10759,"nameID":2105982,"descriptionID":2305982,"name":"专属红包","description":"熊猫人为少侠准备的专属红包,内含30000潜能.","quantity":30000,"data4":1},
  {"id":10762,"data1":10762,"nameID":2105985,"descriptionID":2305985,"name":"二锅头","description":"选用优质高粱发酵而成的好酒,香气芬芳,酒质醇厚.饮下可获得10000潜能.","quantity":10000,"data4":1},
  {"id":10763,"data1":10763,"nameID":2105986,"descriptionID":2305986,"name":"年糕","description":"选用优质糯米,多次捶打制成的传统小吃,洁白如霜,柔软爽滑,食用可获得20000潜能.","quantity":20000,"data4":1},
  {"id":10791,"data1":10791,"nameID":2106014,"descriptionID":2306014,"name":"甜面酱春饼","description":"使用后可获得潜能*5000","quantity":5000},
  {"id":10793,"data1":10793,"nameID":2106016,"descriptionID":2306016,"name":"芝麻酱春饼","description":"使用后可获得潜能*10000","quantity":10000},
  {"id":10794,"data1":10794,"nameID":2106017,"descriptionID":2306017,"name":"蒜蓉辣酱春饼","description":"使用后可获得潜能*50000","quantity":50000},
  {"id":10795,"data1":10795,"nameID":2106018,"descriptionID":2306018,"name":"秘制春酱春饼","description":"使用后可获得潜能*100000","quantity":100000},
  {"id":10804,"data1":10796,"nameID":2100804,"descriptionID":2300804,"name":"碧波潜能鱼","description":"可获得潜能*500","quantity":500},
  {"id":10835,"data1":10835,"nameID":2106058,"descriptionID":2306058,"name":"30w潜能包","description":"潜能礼包,使用后可以获得300000潜能","quantity":300000},
  {"id":10872,"data1":10872,"nameID":2106095,"descriptionID":2306095,"name":"蜜桃冰露","description":"使用后可获得潜能*5000","quantity":5000},
  {"id":10874,"data1":10874,"nameID":2106097,"descriptionID":2306097,"name":"西瓜雪顶","description":"使用后可获得潜能*10000","quantity":10000},
  {"id":10875,"data1":10875,"nameID":2106098,"descriptionID":2306098,"name":"草莓冰砖","description":"使用后可获得潜能*50000","quantity":50000},
  {"id":10876,"data1":10876,"nameID":2106099,"descriptionID":2306099,"name":"特调炖冰","description":"使用后可获得潜能*100000","quantity":100000},
].map(Object.freeze));
const byID=new Map(contracts.map(row=>[row.id,row]));
const MAX_BATCH=999;
const integer=value=>(typeof value==='number'||typeof value==='string'&&/^[0-9]+$/.test(value))&&Number.isSafeInteger(Number(value))?Number(value):NaN;
const keys=(object,expected)=>object&&typeof object==='object'&&!Array.isArray(object)&&Object.keys(object).length===expected.length&&expected.every(key=>Object.hasOwn(object,key));
const empty=value=>Array.isArray(value)&&value.length===0;
function rawQuantity(value){
  const fields=['offset','xo','chsm','_actIntv','_value','tag'];
  if(!keys(value,fields)||value.tag!=='cfQu'||!Number.isInteger(value.offset)||!Number.isInteger(value.xo)||
    !['chsm','_actIntv','_value'].every(key=>Array.isArray(value[key])&&value[key].length===1&&Number.isFinite(value[key][0])))return NaN;
  // Original MadNumber getter returns this difference; _actIntv is metadata.
  return value._value[0]-value.offset;
}
function matchingDrop(drop,row,isRaw){
  const fields=['ID','DropType',...Array.from({length:5},(_,i)=>['Item'+(i+1),'probability'+(i+1)]).flat()];
  if(!keys(drop,fields)||drop.ID!==row.drop||drop.DropType!==0||drop.probability1!==100)return false;
  const first=drop.Item1;
  if(!keys(first,isRaw?['id','_quantity']:['id','quantity'])||first.id!==4003||
    (isRaw?rawQuantity(first._quantity):first.quantity)!==row.quantity)return false;
  for(let n=2;n<=5;n++)if(drop['Item'+n]!==null||drop['probability'+n]!==0)return false;
  return true;
}
function matchingItem(item,row){
  return item&&item.ID===row.id&&item.Type===2&&item.Effect===13&&item.EquipType===0&&
    item.Data1===row.data1&&item.Name===row.nameID&&item.Description===row.descriptionID&&
    item.box_condition==='0'&&empty(item.DeleteDate)&&empty(item.SpecialData)&&empty(item.BuffSet)&&
    [1,2,3,4,5].every(i=>empty(item['Condition'+i])&&item['Property'+i]===0&&(i===1||item['Data'+i]===(i===4?(row.data4||0):0)));
}
function contract(id,source={items,rawItems:raw.item,texts,drops,rawDrops:raw.drop}){
  const row=byID.get(id);if(!row)return null;
  const changed=()=>{throw Error('该潜能道具的原版内容与固定奖励契约不一致，请核对配套内容');};
  if(!matchingItem(source.items[row.id],row)||!matchingItem(source.rawItems[row.id],row)||
    source.texts[row.nameID]!==row.name||source.texts[row.descriptionID]!==row.description||
    source.items[4003]?.ID!==4003||source.items[4003].Type!==5||source.items[4003].Effect!==0||
    source.rawItems[4003]?.ID!==4003||source.rawItems[4003].Type!==5||source.rawItems[4003].Effect!==0)changed();
  if(row.drop){if(!matchingDrop(source.drops[row.drop],row,false)||!matchingDrop(source.rawDrops[row.drop],row,true))changed();}
  else if(Object.hasOwn(source.drops,row.data1)||Object.hasOwn(source.rawDrops,row.data1))changed();
  return row;
}
function available(role,row,n){
  const owned=inventory.count(role,row.id),potential=inventory.count(role,4003),reward=row.quantity*n;
  return Number.isSafeInteger(n)&&n>=1&&n<=MAX_BATCH&&Number.isSafeInteger(owned)&&owned>=n&&
    Number.isSafeInteger(potential)&&potential>=0&&Number.isSafeInteger(reward)&&inventory.canHold(4003,potential+reward);
}
function rpc(method,p={}){
  if(method!=='useItem')return null;
  const id=integer(p.itemID);if(!byID.has(id))return null;
  let row;try{row=contract(id);}catch(error){return {eRet:0,localUnsupported:true,message:error.message};}
  const n=p.itemNum===undefined?1:integer(p.itemNum),store=require('./store.cjs');
  if(!available(store.get(),row,n))return {eRet:2,message:'道具数量、潜能或本次使用数量无效'};
  try{store.update(role=>{
    if(!available(role,row,n))throw Error('道具数量或潜能已改变');
    inventory.change(role,id,-n);inventory.change(role,4003,row.quantity*n);
  });}catch(error){return {eRet:0,message:error.message};}
  // main emits absolute ivch/eco after commit; native RewardUI only displays
  // this reward delta and must not grant it again. This is not a replay token:
  // a subsequent use with remaining stock is a distinct intentional use.
  return {eRet:1,itemID:id,itemNum:n,rewardArray:{4003:row.quantity*n}};
}
module.exports={rpc,contract,contracts,MAX_BATCH};

