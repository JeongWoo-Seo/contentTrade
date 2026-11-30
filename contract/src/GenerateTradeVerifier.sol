// SPDX-License-Identifier: GPL-3.0
/*
    Copyright 2021 0KIMS association.

    This file is generated with [snarkJS](https://github.com/iden3/snarkjs).

    snarkJS is a free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published by
    the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    snarkJS is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY
    or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public
    License for more details.

    You should have received a copy of the GNU General Public License
    along with snarkJS. If not, see <https://www.gnu.org/licenses/>.
*/

pragma solidity >=0.7.0 <0.9.0;

contract GenerateTradeVerifier {
    // Scalar field size
    uint256 constant r    = 21888242871839275222246405745257275088548364400416034343698204186575808495617;
    // Base field size
    uint256 constant q   = 21888242871839275222246405745257275088696311157297823662689037894645226208583;

    // Verification Key data
    uint256 constant alphax  = 5900800843891941697359327619982424971088189675754691525997817085873167399881;
    uint256 constant alphay  = 20592081585210308495784949749856532888922490021654464468830977801858887286083;
    uint256 constant betax1  = 16690786764718658597468901121455977752497261479656499012386787421109234330701;
    uint256 constant betax2  = 19645295497785241868520651139927205840652721907830231869139399685683763629222;
    uint256 constant betay1  = 7522713343191254645882681396942219764632410168308786102397769214323884708975;
    uint256 constant betay2  = 18816686513098083256866390637213766080357313178674256392063160913979766643999;
    uint256 constant gammax1 = 11559732032986387107991004021392285783925812861821192530917403151452391805634;
    uint256 constant gammax2 = 10857046999023057135944570762232829481370756359578518086990519993285655852781;
    uint256 constant gammay1 = 4082367875863433681332203403145435568316851327593401208105741076214120093531;
    uint256 constant gammay2 = 8495653923123431417604973247489272438418190587263600148770280649306958101930;
    uint256 constant deltax1 = 483999143914050704980835824332124474038667091506670803649397971575243184890;
    uint256 constant deltax2 = 6373908138712228610367952852184089130204177816940818105366952766420765426610;
    uint256 constant deltay1 = 19069601164901176031317782436503426924452525734907899363564016454555229673274;
    uint256 constant deltay2 = 20632478874641852011449824988739666912190349508339828367131210792808787678284;

    
    uint256 constant IC0x = 13340960775006242589010821211887673734936258862753307196922721758319791621888;
    uint256 constant IC0y = 5923285033098884015281526715024989066340739431622239710734521427590754848427;
    
    uint256 constant IC1x = 9369132593516104077902931094922807792210525694019527992763958132884434686537;
    uint256 constant IC1y = 20655139750073440461328835645392050711865268768843032730063857223138364639874;
    
    uint256 constant IC2x = 9152453546179803415659798680847131934794541901923023701715546678498273650024;
    uint256 constant IC2y = 18506546572165606611433382441624154896514838540459424475052455146267147678000;
    
    uint256 constant IC3x = 14364094063104975381233019690658602945538904327811976930257222697959609918541;
    uint256 constant IC3y = 2285529796361650186953361581950026952264365565201640081805273875899208110133;
    
    uint256 constant IC4x = 12481918862426251596842715558987220110199515676140616903164148877136212756183;
    uint256 constant IC4y = 10443322940252565944451051125666645962677335744084855972623338196580560793673;
    
    uint256 constant IC5x = 5348901885848328700484799101925502977380355468130434144780888135072172073126;
    uint256 constant IC5y = 10505736574921341680720142127221288249844446083130086956400598261659805479178;
    
    uint256 constant IC6x = 8339609482577661055340218973923502099384620961117860097451460215687660120125;
    uint256 constant IC6y = 4065946120855533437708555192578629511999199793777665776166194627190728383488;
    
    uint256 constant IC7x = 2555245622733067046265920918610363080031437153381360356223336713400219322872;
    uint256 constant IC7y = 7387298835101582974174582900775435828354697156596759848509544718680293615490;
    
    uint256 constant IC8x = 707732541172587818701108361530577033513536350619411371418675918619889694920;
    uint256 constant IC8y = 15192053474962086063967476618772905823252744095249207276295879839330246064605;
    
    uint256 constant IC9x = 7106747876486678687965052435865450961946373170661804081598082019593913904365;
    uint256 constant IC9y = 17698758841815666990456083270823396679929998056843086277887578460897348547373;
    
    uint256 constant IC10x = 19714992789946461802738287588480503510585409783196898162444086856981031659803;
    uint256 constant IC10y = 18376480607208526086716888212818191933024663203263354833086126562256384809815;
    
    uint256 constant IC11x = 2782310588610605266682819195784141833722461700360569437173065061992153859329;
    uint256 constant IC11y = 3336324774871777356287528533261424773666912344930553050517652547236447920418;
    
    uint256 constant IC12x = 1776618868478942894567982304050640383313978362525336222559451398370221839970;
    uint256 constant IC12y = 21692291129914368743569482725942785716434266917348950771548085587114053819772;
    
    uint256 constant IC13x = 15340449172654922163951965347058172350425611489872165994859720551570852856962;
    uint256 constant IC13y = 20578648992481867656579882242707807573367513474627593955958503806381687684008;
    
    uint256 constant IC14x = 19524048118664929287430883326304551998342446238887039149943353119496917941014;
    uint256 constant IC14y = 1168788020415063061648150061230324346696791826017943353906854172129671113150;
    
    uint256 constant IC15x = 12224391320627275054278176156441306852390099530351034000159360903843849346210;
    uint256 constant IC15y = 6738990248646248850600186598917278449433782894250015820831618570370584418492;
    
    uint256 constant IC16x = 12372766608216028459115838582159977066750264755752330990513582101580897656926;
    uint256 constant IC16y = 20533919962424896216164926797157696958293565961080500402623320887682576082930;
    
    uint256 constant IC17x = 1079275990213630535237673368121313290518383406596589742001501835460222864395;
    uint256 constant IC17y = 7146578811581955561559353224650583366480655980308262631182850193351725593190;
    
 
    // Memory data
    uint16 constant pVk = 0;
    uint16 constant pPairing = 128;

    uint16 constant pLastMem = 896;

    function verifyProof(uint[2] calldata _pA, uint[2][2] calldata _pB, uint[2] calldata _pC, uint[17] calldata _pubSignals) public view returns (bool) {
        assembly {
            function checkField(v) {
                if iszero(lt(v, r)) {
                    mstore(0, 0)
                    return(0, 0x20)
                }
            }
            
            // G1 function to multiply a G1 value(x,y) to value in an address
            function g1_mulAccC(pR, x, y, s) {
                let success
                let mIn := mload(0x40)
                mstore(mIn, x)
                mstore(add(mIn, 32), y)
                mstore(add(mIn, 64), s)

                success := staticcall(sub(gas(), 2000), 7, mIn, 96, mIn, 64)

                if iszero(success) {
                    mstore(0, 0)
                    return(0, 0x20)
                }

                mstore(add(mIn, 64), mload(pR))
                mstore(add(mIn, 96), mload(add(pR, 32)))

                success := staticcall(sub(gas(), 2000), 6, mIn, 128, pR, 64)

                if iszero(success) {
                    mstore(0, 0)
                    return(0, 0x20)
                }
            }

            function checkPairing(pA, pB, pC, pubSignals, pMem) -> isOk {
                let _pPairing := add(pMem, pPairing)
                let _pVk := add(pMem, pVk)

                mstore(_pVk, IC0x)
                mstore(add(_pVk, 32), IC0y)

                // Compute the linear combination vk_x
                
                g1_mulAccC(_pVk, IC1x, IC1y, calldataload(add(pubSignals, 0)))
                
                g1_mulAccC(_pVk, IC2x, IC2y, calldataload(add(pubSignals, 32)))
                
                g1_mulAccC(_pVk, IC3x, IC3y, calldataload(add(pubSignals, 64)))
                
                g1_mulAccC(_pVk, IC4x, IC4y, calldataload(add(pubSignals, 96)))
                
                g1_mulAccC(_pVk, IC5x, IC5y, calldataload(add(pubSignals, 128)))
                
                g1_mulAccC(_pVk, IC6x, IC6y, calldataload(add(pubSignals, 160)))
                
                g1_mulAccC(_pVk, IC7x, IC7y, calldataload(add(pubSignals, 192)))
                
                g1_mulAccC(_pVk, IC8x, IC8y, calldataload(add(pubSignals, 224)))
                
                g1_mulAccC(_pVk, IC9x, IC9y, calldataload(add(pubSignals, 256)))
                
                g1_mulAccC(_pVk, IC10x, IC10y, calldataload(add(pubSignals, 288)))
                
                g1_mulAccC(_pVk, IC11x, IC11y, calldataload(add(pubSignals, 320)))
                
                g1_mulAccC(_pVk, IC12x, IC12y, calldataload(add(pubSignals, 352)))
                
                g1_mulAccC(_pVk, IC13x, IC13y, calldataload(add(pubSignals, 384)))
                
                g1_mulAccC(_pVk, IC14x, IC14y, calldataload(add(pubSignals, 416)))
                
                g1_mulAccC(_pVk, IC15x, IC15y, calldataload(add(pubSignals, 448)))
                
                g1_mulAccC(_pVk, IC16x, IC16y, calldataload(add(pubSignals, 480)))
                
                g1_mulAccC(_pVk, IC17x, IC17y, calldataload(add(pubSignals, 512)))
                

                // -A
                mstore(_pPairing, calldataload(pA))
                mstore(add(_pPairing, 32), mod(sub(q, calldataload(add(pA, 32))), q))

                // B
                mstore(add(_pPairing, 64), calldataload(pB))
                mstore(add(_pPairing, 96), calldataload(add(pB, 32)))
                mstore(add(_pPairing, 128), calldataload(add(pB, 64)))
                mstore(add(_pPairing, 160), calldataload(add(pB, 96)))

                // alpha1
                mstore(add(_pPairing, 192), alphax)
                mstore(add(_pPairing, 224), alphay)

                // beta2
                mstore(add(_pPairing, 256), betax1)
                mstore(add(_pPairing, 288), betax2)
                mstore(add(_pPairing, 320), betay1)
                mstore(add(_pPairing, 352), betay2)

                // vk_x
                mstore(add(_pPairing, 384), mload(add(pMem, pVk)))
                mstore(add(_pPairing, 416), mload(add(pMem, add(pVk, 32))))


                // gamma2
                mstore(add(_pPairing, 448), gammax1)
                mstore(add(_pPairing, 480), gammax2)
                mstore(add(_pPairing, 512), gammay1)
                mstore(add(_pPairing, 544), gammay2)

                // C
                mstore(add(_pPairing, 576), calldataload(pC))
                mstore(add(_pPairing, 608), calldataload(add(pC, 32)))

                // delta2
                mstore(add(_pPairing, 640), deltax1)
                mstore(add(_pPairing, 672), deltax2)
                mstore(add(_pPairing, 704), deltay1)
                mstore(add(_pPairing, 736), deltay2)


                let success := staticcall(sub(gas(), 2000), 8, _pPairing, 768, _pPairing, 0x20)

                isOk := and(success, mload(_pPairing))
            }

            let pMem := mload(0x40)
            mstore(0x40, add(pMem, pLastMem))

            // Validate that all evaluations ∈ F
            
            checkField(calldataload(add(_pubSignals, 0)))
            
            checkField(calldataload(add(_pubSignals, 32)))
            
            checkField(calldataload(add(_pubSignals, 64)))
            
            checkField(calldataload(add(_pubSignals, 96)))
            
            checkField(calldataload(add(_pubSignals, 128)))
            
            checkField(calldataload(add(_pubSignals, 160)))
            
            checkField(calldataload(add(_pubSignals, 192)))
            
            checkField(calldataload(add(_pubSignals, 224)))
            
            checkField(calldataload(add(_pubSignals, 256)))
            
            checkField(calldataload(add(_pubSignals, 288)))
            
            checkField(calldataload(add(_pubSignals, 320)))
            
            checkField(calldataload(add(_pubSignals, 352)))
            
            checkField(calldataload(add(_pubSignals, 384)))
            
            checkField(calldataload(add(_pubSignals, 416)))
            
            checkField(calldataload(add(_pubSignals, 448)))
            
            checkField(calldataload(add(_pubSignals, 480)))
            
            checkField(calldataload(add(_pubSignals, 512)))
            

            // Validate all evaluations
            let isValid := checkPairing(_pA, _pB, _pC, _pubSignals, pMem)

            mstore(0, isValid)
             return(0, 0x20)
         }
     }
 }
