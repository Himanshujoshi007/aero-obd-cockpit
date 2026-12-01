export interface DtcGuideEntry {
  code: string;
  title: string;
  severity: 'critical' | 'warning' | 'info';
  whyItHappens: string;
  potentialIssues: string[];
  repairGuide: string[];
}

export const TATA_NANO_DTC_CATALOG: Record<string, DtcGuideEntry> = {
  P0106: {
    code: 'P0106',
    title: 'MAP / Barometric Pressure Circuit Range/Performance',
    severity: 'warning',
    whyItHappens:
      'The 2013 Tata Nano 624cc MPFI relies on the Manifold Absolute Pressure (MAP) sensor instead of a MAF sensor. P0106 triggers when the ECU sees erratic intake manifold pressure vs. throttle/RPM—often due to a vacuum leak, clogged MAP port, or heat-soaked rear-bay wiring.',
    potentialIssues: [
      'Rough idling, hesitation on acceleration, or stalling at signals',
      'Rich or lean air-fuel mixture causing poor mileage (drop below 15 km/L)',
      'Black smoke from exhaust or secondary O2 code (P0130)',
    ],
    repairGuide: [
      '1. Inspect the MAP sensor mounted on the intake manifold in the rear engine bay for loose 4-pin connector or cracked vacuum hose.',
      '2. Check for intake vacuum leaks around throttle body gasket and brake booster hose.',
      '3. Clean the MAP sensor tip gently using electronics contact cleaner (never poke inside).',
      '4. Verify 5V reference supply at the MAP harness with ignition ON; repair chafed wires.',
      '5. Clear code and test drive; replace MAP sensor if kPa stays stuck at ~101 kPa or jumps erratically.',
    ],
  },
  P0107: {
    code: 'P0107',
    title: 'MAP Sensor Circuit Low Input',
    severity: 'warning',
    whyItHappens: 'MAP signal voltage dropped below ~0.2V due to a short to ground, broken 5V reference wire, or failed MAP sensor.',
    potentialIssues: ['Severe loss of power', 'Hard starting', 'Excessive fuel consumption'],
    repairGuide: [
      '1. Unplug the MAP connector and check pins for corrosion or moisture.',
      '2. Test 5V reference and ground continuity at the harness.',
      '3. Inspect rear engine loom for melted insulation near the exhaust.',
      '4. Replace MAP sensor if wiring checks good.',
    ],
  },
  P0108: {
    code: 'P0108',
    title: 'MAP Sensor Circuit High Input',
    severity: 'warning',
    whyItHappens: 'MAP signal voltage is stuck near 5V (reads ~105+ kPa even at idle) due to an open ground wire or shorted sensor.',
    potentialIssues: ['Very rich running, black smoke', 'Fouled spark plugs', 'Rough idle'],
    repairGuide: [
      '1. Check the sensor ground wire continuity to battery negative / ECU.',
      '2. Inspect intake manifold for major vacuum hose disconnection.',
      '3. Replace MAP sensor if ground is intact.',
    ],
  },
  P0113: {
    code: 'P0113',
    title: 'Intake Air Temperature (IAT) Sensor Circuit High',
    severity: 'info',
    whyItHappens: 'Open circuit or unplugged IAT sensor (integrated into the MAP/IAT unit on the Tata Nano), causing ECU to read -40°C.',
    potentialIssues: ['Slightly rich fuel mixture', 'Lower fuel economy on warm days'],
    repairGuide: [
      '1. Check the 4-pin MAP/IAT connector in the rear engine bay.',
      '2. Look for broken signal wire in the harness near the airbox.',
      '3. Replace combined MAP/IAT sensor if IAT stays fixed at -40°C.',
    ],
  },
  P0117: {
    code: 'P0117',
    title: 'Engine Coolant Temperature (ECT) Sensor Circuit Low',
    severity: 'critical',
    whyItHappens: 'Short to ground in ECT wiring or failed ECT sensor making the ECU think coolant is >130°C.',
    potentialIssues: ['Radiator fan stays ON nonstop', 'False overheat warning', 'Hard cold starting'],
    repairGuide: [
      '1. Inspect the 2-pin ECT sensor near the cylinder head/thermostat housing.',
      '2. Check for pinched or melted wires touching the engine block.',
      '3. Replace ECT sensor if live coolant temp spikes unrealistically.',
    ],
  },
  P0118: {
    code: 'P0118',
    title: 'Engine Coolant Temperature (ECT) Sensor Circuit High',
    severity: 'critical',
    whyItHappens: 'Open circuit, loose plug, or failed ECT sensor causing ECU to read -40°C. Very common on rear-engine Tata Nano due to heat & vibration.',
    potentialIssues: [
      'Radiator fan may not turn ON at 98°C, risking real overheating',
      'ECU dumps extra fuel (cold-start enrichment) hurting mileage',
      'High-temp warning lamp may blink erroneously',
    ],
    repairGuide: [
      '1. Locate the ECT sensor on the rear engine cylinder head and reseat its 2-pin plug.',
      '2. Check for broken/rodent-chewed wires in the rear harness.',
      '3. Check coolant level at the front reservoir AND bleed air from the long front-to-rear coolant pipes.',
      '4. Replace the ECT sensor (inexpensive OEM part) if live OBD temp reads -40°C.',
    ],
  },
  P0122: {
    code: 'P0122',
    title: 'Throttle Position Sensor (TPS) Circuit Low',
    severity: 'warning',
    whyItHappens: 'TPS signal voltage below minimum threshold due to worn TPS track, loose plug, or broken 5V wire.',
    potentialIssues: ['Sluggish throttle response', 'Jerking on light pedal', 'High idle'],
    repairGuide: [
      '1. Clean the throttle body and check the 3-pin TPS connector.',
      '2. Watch live Throttle % while pressing pedal—if it jumps or stays 0%, replace TPS.',
    ],
  },
  P0130: {
    code: 'P0130',
    title: 'O2 Sensor Circuit Malfunction (Bank 1, Sensor 1)',
    severity: 'warning',
    whyItHappens: 'Upstream oxygen sensor (before catalytic converter) is not oscillating between 0.1V and 0.9V, or exhaust leak / wiring damage occurred.',
    potentialIssues: ['Poor fuel economy', 'ECU stuck in Open Loop', 'Failed emission test'],
    repairGuide: [
      '1. Inspect the exhaust manifold & upstream O2 sensor connector in the rear bay for burnt wires.',
      '2. Check for exhaust leaks before the sensor.',
      '3. Watch live O2 B1S1 voltage—at warm idle it should cycle between ~0.1V and ~0.85V every 1–2s.',
      '4. Replace upstream O2 sensor if flatlined around 0.45V.',
    ],
  },
  P0135: {
    code: 'P0135',
    title: 'O2 Sensor Heater Circuit Malfunction (Bank 1, Sensor 1)',
    severity: 'warning',
    whyItHappens: 'Internal heater element in the upstream O2 sensor burned out or blown O2 heater fuse.',
    potentialIssues: ['Slow warm-up into Closed Loop', 'Higher cold-start fuel usage'],
    repairGuide: [
      '1. Check engine bay fuses for O2 heater / EFI.',
      '2. Measure resistance across the two same-colored heater wires on the O2 sensor (typically 4–12 ohms).',
      '3. Replace O2 sensor if heater circuit is open.',
    ],
  },
  P0136: {
    code: 'P0136',
    title: 'O2 Sensor Circuit Malfunction (Bank 1, Sensor 2)',
    severity: 'info',
    whyItHappens: 'Downstream O2 sensor (after catalytic converter) wiring damaged by road debris/heat or sensor aged.',
    potentialIssues: ['Check Engine Light ON', 'Catalytic efficiency monitoring disabled'],
    repairGuide: [
      '1. Inspect downstream O2 sensor under the rear bumper/muffler for torn wires.',
      '2. Verify steady ~0.6–0.75V at warm cruise; replace sensor if dead.',
    ],
  },
  P0171: {
    code: 'P0171',
    title: 'System Too Lean (Bank 1)',
    severity: 'warning',
    whyItHappens: 'ECU is adding >+20% fuel trim (STFT+LTFT) because too much unmeasured air or too little fuel is reaching the 2 cylinders.',
    potentialIssues: ['Engine knocking/pinging under load', 'Overheating tendency', 'Hesitation on hills'],
    repairGuide: [
      '1. Check all intake & vacuum hoses for cracks.',
      '2. Check fuel filter (clogged filter starves injectors) and fuel pump pressure (~3.5 bar).',
      '3. Clean the 2 fuel injectors and inspect O-rings for air leaks.',
    ],
  },
  P0172: {
    code: 'P0172',
    title: 'System Too Rich (Bank 1)',
    severity: 'warning',
    whyItHappens: 'ECU is pulling fuel (-20% trim) due to clogged air filter, leaking injector, or faulty ECT/MAP reading.',
    potentialIssues: ['Strong petrol smell', 'Black soot on spark plugs', 'Poor mileage'],
    repairGuide: [
      '1. Check/replace dirty air filter in the rear engine compartment.',
      '2. Verify ECT sensor reads ~85–95°C when warm (if stuck cold, ECU over-fuels).',
      '3. Inspect fuel injectors for dripping/leaking.',
    ],
  },
  P0300: {
    code: 'P0300',
    title: 'Random / Multiple Cylinder Misfire Detected',
    severity: 'critical',
    whyItHappens: 'The Tata Nano has a 2-cylinder engine; P0300 means one or both cylinders are misfiring due to worn spark plugs, weak ignition coil, bad HT leads, or fuel/MAP issues.',
    potentialIssues: [
      'Heavy engine vibration and loss of power',
      'Unburnt fuel can overheat and destroy the catalytic converter',
      'Stalling at idle',
    ],
    repairGuide: [
      '1. Remove both spark plugs and inspect gap (0.8–0.9 mm) and electrode fouling; replace as a pair.',
      '2. Inspect HT ignition leads & dual-post ignition coil for cracks or carbon tracking.',
      '3. Check battery/charging voltage (13.8–14.4V) and engine ground strap.',
      '4. Test compression and clean fuel injectors if plugs & coil are good.',
    ],
  },
  P0301: {
    code: 'P0301',
    title: 'Cylinder 1 Misfire Detected',
    severity: 'critical',
    whyItHappens: 'Cylinder 1 spark plug, HT wire, ignition coil output, or Cylinder 1 fuel injector fault.',
    potentialIssues: ['Running on 1 cylinder (severe vibration)', 'Catalyst damage risk'],
    repairGuide: [
      '1. Swap spark plug 1 and 2; if misfire moves to P0302, replace spark plugs.',
      '2. Check Cylinder 1 injector connector and spray pattern.',
    ],
  },
  P0302: {
    code: 'P0302',
    title: 'Cylinder 2 Misfire Detected',
    severity: 'critical',
    whyItHappens: 'Cylinder 2 spark plug, HT wire, ignition coil output, or Cylinder 2 fuel injector fault.',
    potentialIssues: ['Running on 1 cylinder (severe vibration)', 'Catalyst damage risk'],
    repairGuide: [
      '1. Inspect Cylinder 2 spark plug & HT cable.',
      '2. Check Cylinder 2 injector wiring and resistance (~12–15 ohms).',
    ],
  },
  P0335: {
    code: 'P0335',
    title: 'Crankshaft Position (CKP) Sensor Circuit',
    severity: 'critical',
    whyItHappens: 'ECU lost RPM signal from the CKP sensor near the flywheel—common if connector vibrates loose or sensor is coated in metallic dust.',
    potentialIssues: ['Engine cranks but refuses to start', 'Sudden stalling while driving'],
    repairGuide: [
      '1. Inspect CKP sensor plug near the bellhousing/flywheel.',
      '2. Clean sensor tip and check air gap.',
      '3. Check wiring continuity to ECU; replace CKP sensor if no RPM shows during cranking.',
    ],
  },
  P0480: {
    code: 'P0480',
    title: 'Cooling Fan 1 Control Circuit Malfunction',
    severity: 'critical',
    whyItHappens: 'ECU commanded the front radiator fan relay ON, but detected an open/shorted relay coil, blown fan fuse, or seized fan motor.',
    potentialIssues: [
      'Engine will overheat rapidly in traffic (especially above 98°C)',
      'Head gasket failure risk if ignored',
    ],
    repairGuide: [
      '1. Check the Radiator Fan Fuse & Relay in the fuse box (under dashboard/front bonnet).',
      '2. With AC ON or coolant >99°C, verify the front radiator fan spins freely.',
      '3. Swap fan relay with an identical non-critical relay to test.',
      '4. Inspect fan motor plug under the front bonnet for corrosion.',
    ],
  },
  P0500: {
    code: 'P0500',
    title: 'Vehicle Speed Sensor (VSS) Malfunction',
    severity: 'warning',
    whyItHappens: 'Gearbox speed sensor failed or wiring damaged, causing 0 km/h on speedometer and erratic idle control.',
    potentialIssues: ['Speedometer drops to 0', 'Odometer stops', 'Stalling when clutching in'],
    repairGuide: [
      '1. Inspect the 3-pin VSS on the rear transaxle.',
      '2. Check for broken wires near the driveshaft.',
      '3. Replace VSS if speedometer stays at 0 while moving.',
    ],
  },
  P0505: {
    code: 'P0505',
    title: 'Idle Air Control (IAC) System Malfunction',
    severity: 'warning',
    whyItHappens: 'Carbon buildup in the IAC stepper motor or vacuum leak preventing ECU from holding ~850 RPM idle.',
    potentialIssues: ['High racing idle or stalling at traffic stops'],
    repairGuide: [
      '1. Remove and clean the IAC valve & throttle body bore with throttle cleaner.',
      '2. Check IAC 4-pin connector and reset ECU by disconnecting battery for 5 mins.',
    ],
  },
  P0562: {
    code: 'P0562',
    title: 'System Voltage Low',
    severity: 'warning',
    whyItHappens: 'ECU detected battery/charging voltage below ~10.5V due to weak battery, slipping alternator belt, or corroded ground.',
    potentialIssues: ['Multiple phantom sensor codes', 'Dim lights', 'Hard starting'],
    repairGuide: [
      '1. Check battery terminals and main engine-to-chassis ground strap.',
      '2. Verify alternator charges at 13.8V–14.4V with engine running.',
      '3. Inspect alternator drive belt tension.',
    ],
  },
};

export function lookupDtcGuide(code: string): DtcGuideEntry {
  const upper = code.toUpperCase().trim();
  if (TATA_NANO_DTC_CATALOG[upper]) {
    return TATA_NANO_DTC_CATALOG[upper];
  }
  return {
    code: upper,
    title: 'Generic / Manufacturer OBD-II Fault Code',
    severity: 'warning',
    whyItHappens:
      'The ECU detected a parameter outside normal operating range on this circuit.',
    potentialIssues: [
      'Check Engine Light illuminated',
      'Possible reduction in fuel efficiency or drivability',
    ],
    repairGuide: [
      '1. Inspect sensor wiring and connectors in the rear engine bay for heat or loose pins.',
      '2. Verify battery voltage (12.6V off / 14V running) and ground connections.',
      '3. Clear code and re-scan after a short drive to confirm if it is persistent.',
    ],
  };
}
