import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL || 'https://sinkvozuwpbrdehwwosv.supabase.co';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY || '';

if (!supabaseServiceKey) {
  console.error('Missing SUPABASE_SERVICE_KEY');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

const DEMO_USER_ID = '00000000-0000-0000-0000-000000000001';

const SAMPLE_GAMES = [
  {
    id: 'tap-target-001',
    instruction: 'TAP!',
    duration: 4,
    tags: ['tap', 'simple', 'beginner'],
    code: `export const metadata = { instruction: 'TAP!', duration: 4, tags: ['tap'] };
export default class TapGame extends Microgame {
  setup() {
    const x = Phaser.Math.Between(100, 540);
    const y = Phaser.Math.Between(100, 540);
    this.target = this.add.circle(x, y, 60, 0xff6b6b);
    this.target.setInteractive();
    this.target.on('pointerdown', () => {
      this.addScore(100);
      this.setOutcome();
      this.target.setFillStyle(0x51cf66);
    });
  }
  tick(delta) {
    const scale = 1 + Math.sin(this.timeElapsed * 10) * 0.15;
    this.target.setScale(scale);
  }
}`
  },
  {
    id: 'dodge-squares-001',
    instruction: 'DODGE!',
    duration: 4,
    tags: ['dodge', 'reflex'],
    code: `export const metadata = { instruction: 'DODGE!', duration: 4, tags: ['dodge'] };
export default class DodgeGame extends Microgame {
  setup() {
    this.player = this.add.circle(320, 550, 25, 0x51cf66);
    this.obstacles = [];
    this.spawnTimer = 0;
    this.hit = false;
    this.input.on('pointermove', (p) => {
      if (!this.hit) this.player.x = Phaser.Math.Clamp(p.x, 30, 610);
    });
    this.addScore(100);
  }
  tick(delta) {
    if (this.hit) return;
    this.spawnTimer += delta;
    if (this.spawnTimer > 0.3) {
      this.spawnTimer = 0;
      this.obstacles.push(this.add.rectangle(Phaser.Math.Between(40, 600), -20, 40, 40, 0xff6b6b));
    }
    for (const obs of this.obstacles) {
      obs.y += 300 * delta * this.speedMultiplier;
      if (Phaser.Math.Distance.Between(obs.x, obs.y, this.player.x, this.player.y) < 40) {
        this.score = 0; this.hit = true; this.setOutcome();
        this.player.setFillStyle(0xff6b6b);
      }
    }
  }
}`
  },
  {
    id: 'catch-stars-001',
    instruction: 'CATCH!',
    duration: 4,
    tags: ['catch', 'collect'],
    code: `export const metadata = { instruction: 'CATCH!', duration: 4, tags: ['catch'] };
export default class CatchGame extends Microgame {
  setup() {
    this.catcher = this.add.rectangle(320, 580, 100, 20, 0x4dabf7);
    this.items = [];
    this.spawnTimer = 0;
    this.caught = 0;
    this.input.on('pointermove', (p) => { this.catcher.x = Phaser.Math.Clamp(p.x, 60, 580); });
  }
  tick(delta) {
    this.spawnTimer += delta;
    if (this.spawnTimer > 0.4) {
      this.spawnTimer = 0;
      this.items.push(this.add.star(Phaser.Math.Between(50, 590), -20, 5, 10, 20, 0xffd43b));
    }
    const bounds = this.catcher.getBounds();
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.y += 250 * delta * this.speedMultiplier;
      if (item.y > 560 && item.y < 600 && item.x > bounds.left && item.x < bounds.right) {
        item.destroy(); this.items.splice(i, 1); this.caught++;
        if (this.caught >= 3) { this.addScore(100); this.setOutcome(); }
      } else if (item.y > 650) { item.destroy(); this.items.splice(i, 1); }
    }
  }
}`
  }
];

async function seed() {
  console.log('Seeding database...\n');

  // 1. Insert demo profile directly (bypassing auth)
  console.log('Creating demo profile...');
  const { error: profileError } = await supabase.from('profiles').upsert({
    id: DEMO_USER_ID,
    username: 'demo_creator',
    display_name: 'Demo Creator'
  });

  if (profileError) {
    console.error('Profile error:', profileError.message);
    // Try without the foreign key constraint - may need to disable RLS
  }

  // 2. Create storage bucket
  console.log('Setting up storage bucket...');
  const { error: bucketError } = await supabase.storage.createBucket('game_code', {
    public: true,
    fileSizeLimit: 1024 * 1024 // 1MB
  });
  if (bucketError && !bucketError.message.includes('already exists')) {
    console.log('Bucket note:', bucketError.message);
  }

  // 3. Upload each game
  for (const game of SAMPLE_GAMES) {
    console.log(`\nUploading: ${game.instruction}...`);

    const codePath = `games/${game.id}/main.js`;

    // Upload code to storage
    const { error: uploadError } = await supabase.storage
      .from('game_code')
      .upload(codePath, game.code, {
        contentType: 'application/javascript',
        upsert: true
      });

    if (uploadError) {
      console.error(`  Upload error: ${uploadError.message}`);
    } else {
      console.log(`  ✓ Code uploaded`);
    }

    // Insert game record
    const { error: gameError } = await supabase.from('games').upsert({
      id: game.id,
      creator_id: DEMO_USER_ID,
      instruction: game.instruction,
      duration: game.duration,
      tags: game.tags,
      code_path: codePath,
      code_hash: 'seed-' + game.id,
      status: 'published',
      published_at: new Date().toISOString()
    });

    if (gameError) {
      console.error(`  Game error: ${gameError.message}`);
    } else {
      console.log(`  ✓ Game record created`);
    }
  }

  console.log('\n✅ Done!');
}

seed().catch(console.error);
