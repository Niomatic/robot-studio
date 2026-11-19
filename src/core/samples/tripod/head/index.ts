import { lowerCollar, fixedHub } from './collar';
import { bandPanel, cameraBandPanel, lightDiffuser } from './panels';
import { upperRing, roofPanel, diffuserRoofPanel, crownCap } from './roof';
import { cameraCassette, bezelInsert } from './camera';
import { statusDiffuser } from './statusDiffuser';

export { HEAD_PART } from './shared';
export const headParts = () => [lowerCollar(), bandPanel(), cameraBandPanel(), upperRing(), roofPanel(), diffuserRoofPanel(), crownCap(), cameraCassette(), bezelInsert(), fixedHub(), lightDiffuser(0), lightDiffuser(1), statusDiffuser()];
