import { parseArgsStringToArgv } from 'string-argv';
console.log(parseArgsStringToArgv(`curl -X POST 'https://api.example.com' -H 'Content-Type: application/json' -d '{"hello": "world"'`));
