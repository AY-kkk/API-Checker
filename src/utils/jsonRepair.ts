import { jsonrepair } from 'jsonrepair';

export interface RepairResult {
  isValid: boolean;
  fixedJson: string;
  diagnostics: string[];
}

export function fixJsonString(jsonStr: string): RepairResult {
  const result: RepairResult = {
    isValid: true,
    fixedJson: jsonStr,
    diagnostics: [],
  };

  try {
    // 首先尝试原生解析，如果是完好的直接返回
    JSON.parse(jsonStr);
    return result;
  } catch (error) {
    result.isValid = false;
  }

  try {
    // 尝试使用 jsonrepair 修复
    const repaired = jsonrepair(jsonStr);
    
    // Parse and stringify to remove whitespace for consistent comparison
    result.fixedJson = JSON.stringify(JSON.parse(repaired));
    result.diagnostics.push('JSON parse failed, attempted to repair structure.');
    
    // 如果需要，可以对比修复前后的字符串给出更具体的诊断信息
    if (!jsonStr.endsWith('}') && repaired.endsWith('}')) {
       result.diagnostics.push('Appended missing trailing brackets/braces.');
    }
  } catch (error: any) {
    result.diagnostics.push(`Failed to repair JSON: ${error.message}`);
  }

  return result;
}
