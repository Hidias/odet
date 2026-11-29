import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

const sql = readFileSync(new URL('../supabase/migrations/0530_vues_terrain_invoker.sql', import.meta.url), 'utf8')
const fonctions = sql.split('create or replace function').slice(1).map((f) => f.split('$f$;')[0])

describe('0530 : vues terrain et annuaire en mode invocateur, lecture seule', () => {
  it('quatre fonctions de lecture du schéma app, security definer, search_path vide', () => {
    expect(fonctions).toHaveLength(4)
    for (const f of fonctions) {
      expect(f).toMatch(/^\s*app\.\w+_lignes\(\)/)
      expect(f).toContain("security definer set search_path = ''")
    }
  })

  it('aucune colonne de prix ni de salaire dans les fonctions', () => {
    for (const f of fonctions) expect(f).not.toMatch(/price|fee|salaire|remuneration|gross|brut/i)
  })

  it('les quatre vues passent en mode invocateur et seule la lecture est accordée', () => {
    for (const v of ['itv_parts_terrain', 'itv_settings_terrain', 'itv_visit_parts_terrain', 'v_hr_annuaire']) {
      expect(sql).toContain(`alter view public.${v} set (security_invoker = true);`)
    }
    expect(sql).toMatch(/revoke all on public\.itv_parts_terrain[\s\S]*from public, anon, authenticated;/)
    expect(sql).toMatch(/grant select on public\.itv_parts_terrain[\s\S]*to authenticated, service_role;/)
    expect(sql).not.toMatch(/grant (insert|update|delete|all)[^;]*_terrain/i)
  })

  it('les fonctions sont fermées à anon', () => {
    expect(sql).toMatch(/revoke all on function app\.itv_parts_terrain_lignes\(\)[\s\S]*from public, anon;/)
  })
})
