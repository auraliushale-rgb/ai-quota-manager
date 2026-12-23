'use strict';

// Synthetic, single-process reference only. The integrating app supplies
// durable transactional persistence, authenticated IDs and resolved plans.
function integer(n, name, positive=false) {
  if (!Number.isSafeInteger(n) || n < (positive ? 1 : 0)) throw new TypeError(name+' must be a '+(positive?'positive ':'nonnegative ')+'safe integer');
  return n;
}
function id(s, name) {
  if (typeof s !== 'string' || !s.trim()) throw new TypeError(name+' required');
  return s;
}
function add(a,b) { return integer(a+b,'sum'); }

class QuotaLedger {
  #plans; #accounts=new Map(); #requests=new Map(); #clock; #day; #month; #lease;
  constructor({plans, dailyMs=86400000, monthlyMs=2592000000, leaseMs=90000, clock=Date.now}={}) {
    if (!plans || typeof plans !== 'object' || typeof clock !== 'function') throw new TypeError('plans and clock required');
    this.#plans = new Map(Object.entries(plans).map(([tier,p])=>[id(tier,'tier'),{daily:integer(p.daily,'daily'),monthly:integer(p.monthly,'monthly')}]));
    this.#clock=clock;this.#day=integer(dailyMs,'dailyMs',true);this.#month=integer(monthlyMs,'monthlyMs',true);this.#lease=integer(leaseMs,'leaseMs',true);
  }
  #now() { return integer(this.#clock(),'clock'); }
  #plan(tier) { const p=this.#plans.get(tier);if(!p)throw new Error('Unknown tier');return p; }
  #account(user) {const a=this.#accounts.get(id(user,'user'));if(!a)throw new Error('Unknown account');return a;}
  #rotate(a,now) {
    for(const k of ['daily','monthly']) if(a[k].end!==null && now>=a[k].end) a[k]={used:0,end:null};
  }
  #request(user,key) {const r=this.#requests.get(id(key,'request'));if(!r || r.user!==user)throw new Error('Unknown or mismatched request');return r;}
  #snapshot(r) {return {...r};}
  setAccount(user,{tier,dailyOverride=null,monthlyOverride=null,unlimited=false}={}) {
    id(user,'user');this.#plan(tier);if(typeof unlimited!=='boolean')throw new TypeError('unlimited must be boolean');
    if(dailyOverride!==null)integer(dailyOverride,'dailyOverride');if(monthlyOverride!==null)integer(monthlyOverride,'monthlyOverride');
    const a=this.#accounts.get(user)||{daily:{used:0,end:null},monthly:{used:0,end:null},pending:null,lifetime:0};
    Object.assign(a,{tier,dailyOverride,monthlyOverride,unlimited});this.#accounts.set(user,a);
    return this.status(user);
  }
  status(user) {
    const a=this.#account(user), now=this.#now();this.#rotate(a,now);const p=this.#plan(a.tier),r=a.pending&&this.#requests.get(a.pending);
    const reserved=r ? r.estimate : 0;
    const window=(k,limit)=>({limit:a.unlimited?null:limit,used:a[k].used,remaining:a.unlimited?null:Math.max(0,limit-a[k].used-reserved),endsAt:a[k].end});
    return {tier:a.tier,unlimited:a.unlimited,daily:window('daily',a.dailyOverride??p.daily),monthly:window('monthly',a.monthlyOverride??p.monthly),pending:r?{id:r.id,estimate:reserved,needsReconciliation:now>=r.expiresAt}:null,lifetime:a.lifetime};
  }
  reserve(user,key,estimate) {
    const a=this.#account(user), s=this.status(user);id(key,'request');integer(estimate,'estimate',true);
    const old=this.#requests.get(key);
    if(old){if(old.user!==user || old.estimate!==estimate)throw new Error('Request identity or estimate conflict');return {admitted:false,duplicate:true,request:this.#snapshot(old)};}
    if(s.pending)return {admitted:false,reason:s.pending.needsReconciliation?'reconciliation_required':'busy'};
    if(!s.unlimited && (estimate>s.daily.remaining||estimate>s.monthly.remaining))return {admitted:false,reason:'limit'};
    const r={id:key,user,estimate,status:'pending',expiresAt:add(this.#now(),this.#lease),actual:null,overrun:false};
    this.#requests.set(key,r);a.pending=key;return {admitted:true,duplicate:false,request:this.#snapshot(r)};
  }
  settle(user,key,actual) {
    const a=this.#account(user),r=this.#request(user,key);integer(actual,'actual');
    if(r.status==='settled'){if(r.actual!==actual)throw new Error('Settlement conflict');return this.#snapshot(r);}
    if(r.status!=='pending'||a.pending!==key)throw new Error('Request is not pending');
    const now=this.#now();this.#rotate(a,now);
    const life=add(a.lifetime,actual), daily=add(a.daily.used,actual), monthly=add(a.monthly.used,actual);
    const dayEnd=actual>0 ? (a.daily.end??add(now,this.#day)):a.daily.end;
    const monthEnd=actual>0 ? (a.monthly.end??add(now,this.#month)):a.monthly.end;
    a.lifetime=life;a.daily={used:daily,end:dayEnd};a.monthly={used:monthly,end:monthEnd};a.pending=null;
    Object.assign(r,{status:'settled',actual,overrun:actual>r.estimate,settledAt:now});return this.#snapshot(r);
  }
  cancel(user,key,{confirmedNoUsage=false}={}) {
    const a=this.#account(user),r=this.#request(user,key);
    if(r.status==='cancelled')return this.#snapshot(r);
    if(r.status!=='pending'||a.pending!==key)throw new Error('Request is not pending');
    if(confirmedNoUsage!==true)throw new Error('Provider outcome must be confirmed');
    a.pending=null;Object.assign(r,{status:'cancelled',actual:0,settledAt:this.#now()});return this.#snapshot(r);
  }
  resetAllowance(user) {
    const a=this.#account(user);if(a.pending)throw new Error('Reconcile pending request before reset');
    a.daily={used:0,end:null};a.monthly={used:0,end:null};return this.status(user);
  }
}

function estimateCost({input,cached=0,output,reasoning=0},rates) {
  integer(input,'input');integer(cached,'cached');integer(output,'output');integer(reasoning,'reasoning');
  if(cached>input||reasoning>output)throw new RangeError('Token subsets exceed totals');
  const rate=k=>BigInt(integer(rates[k],k+' rate'));
  const n=BigInt(input-cached)*rate('input')+BigInt(cached)*rate('cached')+BigInt(output)*rate('output');
  return (n+999999n)/1000000n;
}

module.exports={QuotaLedger,estimateCost};
