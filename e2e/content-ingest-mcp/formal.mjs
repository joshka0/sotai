import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { Prerequisite, sha, save } from './protocol.mjs';

export class Formal {
  constructor(root,folder,clean=value=>value){this.root=root;this.folder=folder;this.clean=clean;}
  async run(){
    const script=path.join(this.root,'tla/mcp-transfer/check.sh');

    if(!fs.existsSync(script))throw new Prerequisite('missing formal prerequisite: tla/mcp-transfer/check.sh');
    const attempts=[];

    for(let attempt=1;attempt<=2;attempt++){
      const output=[];let timedOut=false;
      const child=spawn('bash',[script],{cwd:this.root,detached:true,stdio:['ignore','pipe','pipe']});

      for(const stream of [child.stdout,child.stderr])stream.on('data',b=>output.push(b));
      const timer=setTimeout(()=>{timedOut=true;process.kill(-child.pid,'SIGTERM');},10*60*1000);
      const code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',resolve);}).finally(()=>clearTimeout(timer));
      const text=this.clean(Buffer.concat(output).toString());
      attempts.push({attempt,code,timedOut,uptime:execFileSync('uptime',{encoding:'utf8'}).trim(),outputSha256:sha(text)});
      fs.writeFileSync(path.join(this.folder,`formal-${attempt}.txt`),text);
      save(this.folder,'formal.json',{command:'bash tla/mcp-transfer/check.sh',attempts});

      if(timedOut&&attempt===1)continue;
      assert.equal(code,0,'MCP transfer formal check must exit 0');
      assert.equal(timedOut,false,'MCP transfer formal check timed out twice');
      const sync=/^in sync with ([0-9a-f]{7,40})\s*$/m.exec(text);
      assert.ok(sync,'formal check must report in sync with a commit; design mode does not count');
      let commit;

      try{commit=execFileSync('git',['rev-parse','--verify',`${sync[1]}^{commit}`],{cwd:this.root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();}
      catch{assert.fail('formal in-sync binding must resolve to a real Git commit');}

      return {command:'bash tla/mcp-transfer/check.sh',exit:0,syncCommit:commit,outputSha256:sha(text)};
    }
  }
  async require(row){
    this.pending??=this.run();const receipt=await this.pending;

    return {row,...receipt};
  }
}
