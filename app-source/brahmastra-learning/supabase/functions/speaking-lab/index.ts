// Retired permanently. No authentication, request-body processing, database access or AI calls.
Deno.serve((request)=>{
 const headers={'Content-Type':'application/json','Access-Control-Allow-Origin':'https://roushanbobdj1.github.io','Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 return new Response(JSON.stringify({error:'feature_removed',enabled:false}),{status:410,headers});
});
