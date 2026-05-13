import { parseAndFixCurl } from './src/parser';
import { executeRequest } from './src/executor';
import { analyzeResponse } from './src/schemaGenerator';
import * as fs from 'fs';

async function run() {
  // 读取你选中的那个残缺脚本
  const brokenCurl = fs.readFileSync('fix_task_hyper3d.sh', 'utf-8').split('\n').slice(15, 27).join('\n');

  console.log('=== 1. 解析与修复 ===');
  const parseResult = parseAndFixCurl(brokenCurl);
  console.log('修复成功。');

  console.log('\n=== 2. 发起真实探测请求 ===');
  try {
    const execResult = await executeRequest(parseResult.requestOptions);
    console.log(`请求状态: ${execResult.success ? '成功' : '失败'}`);
    console.log(`状态码: ${execResult.statusCode}`);
    console.log(`耗时: ${execResult.durationMs}ms`);

    console.log('\n=== 3. 自动生成 JSON Schema 和断言建议 ===');
    if (execResult.data) {
      const analysis = analyzeResponse(execResult.data);
      
      console.log('\n[ 推导出的 JSON Schema 树 ]');
      console.log(JSON.stringify(analysis.schema, null, 2));

      console.log('\n[ 推荐的自动化断言代码 ]');
      console.log(analysis.assertions.join('\n'));
    }

  } catch (err) {
    console.error('执行过程发生意外异常:', err);
  }
}

run();
