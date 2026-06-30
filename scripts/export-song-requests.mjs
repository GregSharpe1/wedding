import { spawn } from 'node:child_process';

function parseArgs(argv) {
  const options = {
    database: 'thesharpes-wedding-rsvps',
    config: 'wrangler.production.toml',
    remote: true,
    pretty: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === '--database') {
      options.database = argv[index + 1] ?? '';
      index += 1;
    } else if (arg === '--config') {
      options.config = argv[index + 1] ?? '';
      index += 1;
    } else if (arg === '--local') {
      options.remote = false;
    } else if (arg === '--pretty') {
      options.pretty = true;
    }
  }

  if (!options.database) {
    throw new Error('Missing required --database <name> argument.');
  }

  if (!options.config) {
    throw new Error('Missing required --config <path> argument.');
  }

  return options;
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });

    child.on('exit', (code) => {
      if (code === 0) {
        resolve(stdout);
        return;
      }

      reject(new Error(stderr.trim() || `${command} ${args.join(' ')} exited with code ${code}.`));
    });
  });
}

function normalizeRequest(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ');
}

function normalizeKey(value) {
  return normalizeRequest(value).toLocaleLowerCase('en-GB');
}

function buildPayload(rows, options) {
  const deduped = new Map();
  let nonEmptyRows = 0;

  for (const row of rows) {
    const request = normalizeRequest(row.song_request);

    if (!request) {
      continue;
    }

    nonEmptyRows += 1;

    const key = normalizeKey(request);
    const existing = deduped.get(key) ?? {
      key,
      request,
      sources: [],
    };

    existing.sources.push({
      rsvpId: Number(row.id),
      createdAt: row.created_at,
      label: row.label,
      inviteType: row.invite_type,
    });

    deduped.set(key, existing);
  }

  return {
    database: options.database,
    environment: 'production',
    totalRows: rows.length,
    nonEmptyRows,
    uniqueRequests: deduped.size,
    duplicateRowsCollapsed: nonEmptyRows - deduped.size,
    requests: [...deduped.values()],
  };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const sql = `
    SELECT
      rsvps.id,
      rsvps.song_request,
      rsvps.created_at,
      invites.label,
      invites.invite_type
    FROM rsvps
    LEFT JOIN invites ON invites.id = rsvps.invite_id
    WHERE rsvps.song_request IS NOT NULL
      AND TRIM(rsvps.song_request) != ''
    ORDER BY rsvps.created_at ASC
  `;

  const args = [
    'wrangler',
    'd1',
    'execute',
    options.database,
    '--config',
    options.config,
    '--json',
    '--command',
    sql,
  ];

  if (options.remote) {
    args.push('--remote');
  }

  const output = await run('npx', args);
  const payload = JSON.parse(output);
  const rows = payload[0]?.results ?? [];
  const result = buildPayload(rows, options);

  process.stdout.write(`${JSON.stringify(result, null, options.pretty ? 2 : 0)}\n`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
