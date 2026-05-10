const fs = require('fs');

async function test() {
  const brokenCurl = fs.readFileSync('fix_task_hyper3d.sh', 'utf-8').split('\n').slice(15, 27).join('\n');
  
  console.log('正在发送残缺 cURL 到 API...');
  const res = await fetch('http://localhost:3000/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ curl: brokenCurl })
  });
  
  const data = await res.json();
  console.log('\n=== API 返回结果 ===');
  console.log(`执行状态: ${data.execution.statusCode} (耗时: ${data.execution.durationMs}ms)`);
  console.log('\n[推荐断言]');
  console.log(data.analysis.assertions.join('\n'));
}

test();
