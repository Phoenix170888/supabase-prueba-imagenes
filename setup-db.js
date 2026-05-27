const fs = require('fs');
const path = require('path');
const dns = require('dns');
const { Client } = require('pg');

// Parse .env file
function parseEnv(filePath) {
    if (!fs.existsSync(filePath)) {
        console.error(`.env file not found at: ${filePath}`);
        process.exit(1);
    }
    const content = fs.readFileSync(filePath, 'utf-8');
    const config = {};
    content.split(/\r?\n/).forEach(line => {
        line = line.trim();
        if (!line || line.startsWith('#')) return;
        const index = line.indexOf('=');
        if (index > 0) {
            const key = line.substring(0, index).trim();
            let val = line.substring(index + 1).trim();
            if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
                val = val.substring(1, val.length - 1);
            }
            config[key] = val;
        }
    });
    return config;
}

const envPath = path.join(__dirname, '.env');
console.log(`Reading environment variables from: ${envPath}`);
const env = parseEnv(envPath);

const supabaseHost = env.SUPABASE_HOST || 'localhost';
// Remove protocol or paths if present in SUPABASE_HOST
const hostDomain = supabaseHost.replace(/^https?:\/\//, '').split('/')[0].split(':')[0];

console.log(`Resolving host domain: ${hostDomain}...`);

dns.lookup(hostDomain, (err, address) => {
    if (err) {
        console.error(`DNS lookup failed for ${hostDomain}. Falling back to 127.0.0.1. Error:`, err.message);
    }
    
    const dbHost = address || '127.0.0.1';
    const dbPort = env.POSTGRES_PORT || 5435;
    const dbUser = env.POOLER_TENANT_ID ? `postgres.${env.POOLER_TENANT_ID}` : 'postgres';
    const dbPassword = env.POSTGRES_PASSWORD;
    const dbName = 'postgres'; // Always connect to 'postgres' database for Supabase schemas

    console.log(`Connecting to database...`);
    console.log(`Host: ${dbHost} (${hostDomain})`);
    console.log(`Port: ${dbPort}`);
    console.log(`User: ${dbUser}`);
    console.log(`Database: ${dbName}`);

    const client = new Client({
        host: dbHost,
        port: dbPort,
        user: dbUser,
        password: dbPassword,
        database: dbName,
        ssl: false
    });

    client.connect()
        .then(() => {
            console.log('Connected to PostgreSQL successfully!');
            console.log('Running schema setup queries...');

            const queries = `
                -- Create image_records table
                CREATE TABLE IF NOT EXISTS public.image_records (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    name TEXT NOT NULL,
                    original_name TEXT NOT NULL,
                    storage_path TEXT NOT NULL,
                    public_url TEXT NOT NULL,
                    size INTEGER NOT NULL,
                    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
                );

                -- Enable Row Level Security (RLS)
                ALTER TABLE public.image_records ENABLE ROW LEVEL SECURITY;

                -- Drop and re-create public read policy
                DROP POLICY IF EXISTS "Allow public read access" ON public.image_records;
                CREATE POLICY "Allow public read access" ON public.image_records 
                    FOR SELECT USING (true);

                -- Drop and re-create public insert policy
                DROP POLICY IF EXISTS "Allow public insert access" ON public.image_records;
                CREATE POLICY "Allow public insert access" ON public.image_records 
                    FOR INSERT WITH CHECK (true);

                -- Drop and re-create public delete policy
                DROP POLICY IF EXISTS "Allow public delete access" ON public.image_records;
                CREATE POLICY "Allow public delete access" ON public.image_records 
                    FOR DELETE USING (true);

                -- Ensure 'images' bucket exists in storage.buckets
                INSERT INTO storage.buckets (id, name, public)
                VALUES ('images', 'images', true)
                ON CONFLICT (id) DO NOTHING;

                -- Enable storage objects policies for 'images' bucket
                -- Allow public select
                DROP POLICY IF EXISTS "Allow public select on images" ON storage.objects;
                CREATE POLICY "Allow public select on images" ON storage.objects
                    FOR SELECT USING (bucket_id = 'images');

                -- Allow public insert
                DROP POLICY IF EXISTS "Allow public insert on images" ON storage.objects;
                CREATE POLICY "Allow public insert on images" ON storage.objects
                    FOR INSERT WITH CHECK (bucket_id = 'images');

                -- Allow public delete
                DROP POLICY IF EXISTS "Allow public delete on images" ON storage.objects;
                CREATE POLICY "Allow public delete on images" ON storage.objects
                    FOR DELETE USING (bucket_id = 'images');
            `;

            return client.query(queries);
        })
        .then(() => {
            console.log('Database setup executed successfully!');
            return client.end();
        })
        .catch(err => {
            console.error('Error during database setup:', err.message);
            process.exit(1);
        });
});
