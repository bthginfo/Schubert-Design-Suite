<script lang="ts">
  /** Small line drawing of a neutral shape. Decoration only: the name always stands beside it. */
  let {shape='envelope',size=34}:{shape?:string|null;size?:number}=$props();
  const paths:Record<string,string>={
    faucet_wall:'M6 10v10M6 15h16a4 4 0 0 1 4 4v3M11 15v-4M11 11h5',
    ceiling_light:'M4 6h24M8 6v5h16V6M10 15l-3 9M16 15v10M22 15l3 9',
    shower_head:'M16 5v6M6 11h20v3H6zM9 18v2M16 18v2M23 18v2M9 24v2M16 24v2M23 24v2',
    towel_rail:'M4 11h24M6 8v6M26 8v6M10 11v13h10V11',
    washbasin_column:'M7 7h18v5c0 2-2 3-4 3H11c-2 0-4-1-4-3zM12 15v12h8V15',
    radiator_panel:'M8 4h16v24H8zM12 8v16M16 8v16M20 8v16',
    sauna:'M4 6h24v20H4zM13 6v20M4 19h9M4 14h9M23 16v3',
    rain_shower:'M9 28V6h12M15 9h12M21 6v3M17 13v2M21 13v3M25 13v2M9 18h4v6',
    faucet:'M12 28V12a5 5 0 0 1 10 0v3M8 28h8M12 18H8M8 18v-3',
    cabinet:'M4 9h24v16H4zM16 9v16M13 15v4M19 15v4',
    bathtub_classic:'M4 14h24c0 6-3 9-7 9H11c-4 0-7-3-7-9zM10 23l-2 4M22 23l2 4M4 14c0-2 1-3 3-3',
    bathtub_oval:'M3 12c0 9 5 13 13 13s13-4 13-13c-4 1.500-22 1.500-26 0z',
    bathtub_rect:'M3 12h26v13H3zM6 12c0 6 2 9 5 9h10c3 0 5-3 5-9',
    bathtub:'M3 14h26c0 7-3 10-8 10H11c-5 0-8-3-8-10zM9 24v3M23 24v3',
    shower_tray:'M6 13h20l3 9H3zM16 17h.010M3 22v3h26v-3',
    shower_screen:'M9 5h14v22H9zM12 14l5-5M12 20l8-8',
    wc:'M6 6h4v16H6zM10 13h14c2 0 3 2 2 4-2 4-6 6-10 6h-6M10 10h13c2 0 3 1 3 3',
    bidet:'M6 12h4v11H6zM10 13h16c0 6-5 9-10 9h-6M14 13V9h4',
    washbasin_round:'M5 13h22c0 7-5 10-11 10S5 20 5 13zM13 26h6',
    washbasin_box:'M4 12h24v11H4zM8 12v5h16v-5',
    washbasin:'M3 12h26c0 6-4 9-9 9h-8c-5 0-9-3-9-9zM13 21v5h6v-5',
    mirror:'M6 6h20v20H6zM10 16l6-6M12 22l10-10',
    radiator:'M8 4v24M24 4v24M8 8h16M8 12h16M8 16h16M8 20h16M8 24h16',
    sink:'M3 10h26v14H3zM7 14h11v7H7zM22 14v7M25 14v7',
    cooktop:'M3 8h26v17H3zM11 13.500a3 3 0 1 0 .010 0M21 13.500a3 3 0 1 0 .010 0',
    lantern:'M10 12h12v14H10zM10 12l6-6 6 6M16 17v4M8 26h16',
    vase:'M12 6h8M13 6c0 4-4 6-4 12 0 5 3 9 7 9s7-4 7-9c0-6-4-8-4-12',
    bowl:'M4 13h24c0 7-5 11-12 11S4 20 4 13zM12 24v3h8v-3',
    cross:'M14 4h4v7h7v4h-7v13h-4V15H7v-4h7z',
    portrait:'M16 5c5 0 8 5 8 11s-3 11-8 11-8-5-8-11 3-11 8-11zM12 22c1-3 7-3 8 0M16 12a3 3 0 1 0 .010 0',
    bench:'M4 14h24v4H4zM7 18v8M25 18v8',
    envelope:'M5 11l11-6 11 6v11l-11 6-11-6zM5 11l11 6 11-6M16 17v11',
  };
</script>
<svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d={paths[shape??'']??paths.envelope}/></svg>
<style>svg{display:block;flex:none}</style>
