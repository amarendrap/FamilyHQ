// Stored amounts are cents. Numerical rates are percentage points.
// Shared by the field renderer and the server's allowlist.
const olTypes=['Cash','Home','Vehicle','Investments','TFSA','RRSP','FHSA','RESP','Other asset','Credit card','Loan','Other debt'];
const olReg=['TFSA','RRSP','FHSA','RESP'];
const olNames={account:'Account or property',mortgage:'Mortgage',reserve:'Emergency fund',subscription:'Subscription',policy:'Insurance',forecast:'Forecast assumptions',retire:'Retirement scenario',buy:'Purchase scenario'};
const olSingle=['reserve','forecast','retire','buy'];
const olSchemas={
 account:{title:'text',type:olTypes,amount:'cash',date:'past'},
 mortgage:{title:'text',amount:'positive',date:'past',rate:[0,35],months:[1,600,1],extra:'cash',due:'date',renew:'date',include:'bool'},
 subscription:{title:'text',amount:'positive',cycle:['Monthly','Yearly','Weekly'],due:'date',decision:['Keep','Review','Consider cancelling'],include:'bool'},
 policy:{title:'text',group:['Vehicle','Home','Life','Travel','Health','Other'],mode:['Active','Quote'],amount:'positive',cycle:['Monthly','Yearly'],coverage:'cash',deductible:'cash',renew:'date',due:'date',note:'note',include:'bool'},
 reserve:{linked:'link',cash:'cash',essential:'positive',months:[1,36,1]},
 forecast:{otherIn:'cash',otherOut:'cash',save:'cash',oneIn:'cash',oneOut:'cash',month:'month',goals:'bool'},
 retire:{age:[18,85,1],target:[18,89,1],end:[50,110,1],capital:'cash',save:'cash',spend:'positive',pension:'cash',pensionAge:[18,100,1],growth:[-10,20],inflation:[0,15]},
 buy:{title:'text',price:'positive',down:'cash',months:[1,480,1],rate:[0,50],running:'cash',room:'cash'}
};
function olFields(kind,type){
 if(typeof kind!=='string'||!Object.hasOwn(olSchemas,kind))return null;
 return kind==='account'&&olReg.includes(type)?{...olSchemas.account,year:[1900,2099,1],contributed:'cash',target:'optional'}:olSchemas[kind]
}
const olKey=(date,title,amount,type)=>JSON.stringify([date,title.trim().replace(/\s+/g,' ').toLowerCase(),amount,type]);
