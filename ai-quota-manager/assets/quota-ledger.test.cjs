'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {QuotaLedger,estimateCost}=require('./quota-ledger.cjs');
function make(){
  let now=1000;const ledger=new QuotaLedger({plans:{free:{daily:100,monthly:200},plus:{daily:200,monthly:400}},dailyMs:100,monthlyMs:300,leaseMs:20,clock:()=>now});
  ledger.setAccount('synthetic-A',{tier:'free'});ledger.setAccount('synthetic-B',{tier:'free'});return {ledger,at:t=>now=t};
}
test('first positive charge starts independent cycles; elapsed expiry is exclusive',()=>{
  const {ledger:l,at}=make();assert.equal(l.status('synthetic-A').daily.endsAt,null);
  l.reserve('synthetic-A','a',40);assert.equal(l.status('synthetic-A').daily.endsAt,null);at(1005);l.settle('synthetic-A','a',35);
  const s=l.status('synthetic-A');assert.equal(s.daily.endsAt,1105);assert.equal(s.monthly.endsAt,1305);
  at(1105);assert.equal(l.status('synthetic-A').daily.used,0);assert.equal(l.status('synthetic-A').monthly.used,35);
  l.reserve('synthetic-A','b',60);l.settle('synthetic-A','b',60);assert.equal(l.status('synthetic-A').daily.endsAt,1205);assert.equal(l.status('synthetic-A').monthly.endsAt,1305);
  at(1305);assert.equal(l.status('synthetic-A').monthly.used,0);assert.equal(l.status('synthetic-A').lifetime,95);
});
test('reservation ceiling, idempotent settlement and user isolation',()=>{
  const {ledger:l}=make();assert.equal(l.reserve('synthetic-A','a',101).reason,'limit');
  assert.equal(l.reserve('synthetic-A','a',100).admitted,true);assert.equal(l.status('synthetic-A').daily.remaining,0);
  const duplicate=l.reserve('synthetic-A','a',100);assert.equal(duplicate.duplicate,true);assert.equal(duplicate.admitted,false);assert.equal(l.reserve('synthetic-A','b',1).reason,'busy');
  assert.throws(()=>l.reserve('synthetic-B','a',100),/conflict/);assert.throws(()=>l.settle('synthetic-B','a',20),/mismatched/);
  l.settle('synthetic-A','a',60);l.settle('synthetic-A','a',60);assert.equal(l.status('synthetic-A').lifetime,60);
  assert.throws(()=>l.settle('synthetic-A','a',61),/conflict/);assert.equal(l.reserve('synthetic-A','b',41).reason,'limit');
  assert.equal(l.reserve('synthetic-A','a',100).admitted,false);
});
test('lease timeout is ambiguous, and late settlement is counted once',()=>{
  const {ledger:l,at}=make();l.reserve('synthetic-A','a',90);at(1020);assert.equal(l.status('synthetic-A').pending.needsReconciliation,true);
  assert.equal(l.reserve('synthetic-A','b',1).reason,'reconciliation_required');
  assert.throws(()=>l.cancel('synthetic-A','a'),/confirmed/);assert.throws(()=>l.resetAllowance('synthetic-A'),/pending/i);
  assert.equal(l.settle('synthetic-A','a',110).overrun,true);assert.equal(l.status('synthetic-A').daily.remaining,0);assert.equal(l.status('synthetic-A').lifetime,110);
});
test('safe cancellation and zero settlement do not start windows',()=>{
  const {ledger:l}=make();l.reserve('synthetic-A','a',20);l.cancel('synthetic-A','a',{confirmedNoUsage:true});l.cancel('synthetic-A','a',{confirmedNoUsage:true});
  assert.equal(l.status('synthetic-A').daily.endsAt,null);assert.equal(l.status('synthetic-A').daily.remaining,100);
  assert.throws(()=>l.settle('synthetic-A','a',20),/pending/);l.reserve('synthetic-A','b',20);l.settle('synthetic-A','b',0);
  assert.equal(l.status('synthetic-A').monthly.endsAt,null);
});
test('both caps, zero/unlimited overrides, upgrade and allowance reset preserve lifetime',()=>{
  const {ledger:l,at}=make();l.reserve('synthetic-A','a',100);l.settle('synthetic-A','a',100);
  at(1100);l.reserve('synthetic-A','b',100);l.settle('synthetic-A','b',100);at(1200);
  assert.equal(l.reserve('synthetic-A','c',1).reason,'limit');l.setAccount('synthetic-A',{tier:'plus'});assert.equal(l.status('synthetic-A').monthly.used,200);
  l.resetAllowance('synthetic-A');assert.equal(l.status('synthetic-A').monthly.used,0);assert.equal(l.status('synthetic-A').lifetime,200);
  l.setAccount('synthetic-A',{tier:'plus',dailyOverride:0});assert.equal(l.reserve('synthetic-A','c',1).reason,'limit');
  l.setAccount('synthetic-A',{tier:'plus',unlimited:true});assert.equal(l.status('synthetic-A').monthly.remaining,null);l.reserve('synthetic-A','c',1000);l.settle('synthetic-A','c',700);assert.equal(l.status('synthetic-A').lifetime,900);
});
test('integer price estimate respects cache/reasoning subsets and rounds up',()=>{
  const rates={input:1000000,cached:200000,output:3000000};
  assert.equal(estimateCost({input:100,cached:20,output:30,reasoning:5},rates),174n);
  assert.equal(estimateCost({input:1,output:0},{input:1,cached:0,output:0}),1n);
  assert.throws(()=>estimateCost({input:10,cached:11,output:1},rates),/subset/);
  assert.throws(()=>estimateCost({input:10,output:1},{input:1,cached:1,output:-1}),/nonnegative/);
});
