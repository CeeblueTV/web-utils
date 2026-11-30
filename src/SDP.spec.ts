/**
 * Copyright 2024 Ceeblue B.V.
 * This file is part of https://github.com/CeeblueTV/web-utils which is released under GNU Affero General Public License.
 * See file LICENSE or go to https://spdx.org/licenses/AGPL-3.0-or-later.html for full license details.
 */

import { describe, it, expect } from 'vitest';
import { SDP } from './SDP';

describe('SDP', () => {
    const fingerprint =
        'sha-256 51:36:ED:78:A4:9F:25:8C:39:9A:0E:A0:B4:9B:6E:04:37:FF:AD:96:93:71:43:88:2C:0B:0F:AB:6F:9A:52:B8';

    const sampleSDP = `v=0
o=- 1699450751193623 0 IN IP4 0.0.0.0
s=-
t=0 0
a=ice-lite
a=group:BUNDLE 0 1
m=audio 9 UDP/TLS/RTP/SAVPF 111
c=IN IP4 0.0.0.0
a=rtcp:9
a=sendonly
a=setup:passive
a=fingerprint:${fingerprint}
a=ice-ufrag:fa37
a=ice-pwd:JncCHryDsbzayy4cBWDxS2
a=rtcp-mux
a=rtcp-rsize
a=rtpmap:111 opus/48000/2
a=rtcp-fb:111 nack
a=mid:0
a=fmtp:111 minptime=10;useinbandfec=1
a=candidate:1 1 udp 2130706431 89.105.221.108 56643 typ host
a=end-of-candidates
m=video 9 UDP/TLS/RTP/SAVPF 106
c=IN IP4 0.0.0.0
a=rtcp:9
a=sendonly
a=setup:passive
a=fingerprint:${fingerprint}
a=ice-ufrag:fa37
a=ice-pwd:JncCHryDsbzayy4cBWDxS2
a=rtcp-mux
a=rtcp-rsize
a=rtpmap:106 H264/90000
a=rtcp-fb:106 nack
a=rtcp-fb:106 goog-remb
a=mid:1
a=fmtp:106 profile-level-id=42e01f;level-asymmetry-allowed=1;packetization-mode=1
a=candidate:1 1 udp 2130706431 89.105.221.108 56643 typ host
a=end-of-candidates`;

    describe('fromString', () => {
        it('should parse the session description', () => {
            const sdp = SDP.fromString(sampleSDP);
            expect(sdp).toBeInstanceOf(Array);
            expect(sdp.v).toBe('0');
            expect(sdp.o).toBe('- 1699450751193623 0 IN IP4 0.0.0.0');
            expect(sdp.s).toBe('-');
            expect(sdp.t).toBe('0 0');
            expect(sdp.group).toBe('BUNDLE 0 1');
            // attribute without value is an empty string, to allow to test it with a sdp.key != null
            expect(sdp['ice-lite']).toBe('');
            // attribute of medias are not set on the session
            expect(sdp.m).toBeUndefined();
            expect(sdp.mid).toBeUndefined();
        });

        it('should parse the media descriptions', () => {
            const sdp = SDP.fromString(sampleSDP);
            expect(sdp.length).toBe(2);
            expect(sdp[0]).toEqual({
                m: 'audio 9 UDP/TLS/RTP/SAVPF 111',
                c: 'IN IP4 0.0.0.0',
                rtcp: '9',
                sendonly: '',
                setup: 'passive',
                fingerprint,
                'ice-ufrag': 'fa37',
                'ice-pwd': 'JncCHryDsbzayy4cBWDxS2',
                'rtcp-mux': '',
                'rtcp-rsize': '',
                rtpmap: '111 opus/48000/2',
                'rtcp-fb': '111 nack',
                mid: '0',
                fmtp: '111 minptime=10;useinbandfec=1',
                candidate: '1 1 udp 2130706431 89.105.221.108 56643 typ host',
                'end-of-candidates': ''
            });
            expect(sdp[1]).toEqual({
                m: 'video 9 UDP/TLS/RTP/SAVPF 106',
                c: 'IN IP4 0.0.0.0',
                rtcp: '9',
                sendonly: '',
                setup: 'passive',
                fingerprint,
                'ice-ufrag': 'fa37',
                'ice-pwd': 'JncCHryDsbzayy4cBWDxS2',
                'rtcp-mux': '',
                'rtcp-rsize': '',
                rtpmap: '106 H264/90000',
                'rtcp-fb': ['106 nack', '106 goog-remb'],
                mid: '1',
                fmtp: '106 profile-level-id=42e01f;level-asymmetry-allowed=1;packetization-mode=1',
                candidate: '1 1 udp 2130706431 89.105.221.108 56643 typ host',
                'end-of-candidates': ''
            });
        });

        it('should be iterable through the media descriptions', () => {
            const medias = [];
            for (const media of SDP.fromString(sampleSDP)) {
                medias.push(media.m);
            }
            expect(medias).toEqual(['audio 9 UDP/TLS/RTP/SAVPF 111', 'video 9 UDP/TLS/RTP/SAVPF 106']);
        });

        it('should parse a SDP with CRLF line endings', () => {
            const sdp = SDP.fromString(sampleSDP.replace(/\n/g, '\r\n') + '\r\n');
            expect(sdp).toEqual(SDP.fromString(sampleSDP));
            expect(sdp.s).toBe('-');
            expect(sdp[1].mid).toBe('1');
        });

        it('should handle empty SDP', () => {
            const sdp = SDP.fromString('');
            expect(sdp).toBeInstanceOf(Array);
            expect(sdp.length).toBe(0);
            expect(Object.keys(sdp)).toEqual([]);
        });

        it('should ignore empty lines and surrounding spaces', () => {
            const sdp = SDP.fromString('\n  v=0  \n\n\ts= - \n   \n a = ice-lite \n\n');
            expect(sdp.length).toBe(0);
            expect(Object.keys(sdp)).toEqual(['v', 's', 'ice-lite']);
            expect(sdp.v).toBe('0');
            expect(sdp.s).toBe('-');
            expect(sdp['ice-lite']).toBe('');
        });

        it('should ignore an attribute without name', () => {
            const sdp = SDP.fromString('v=0\na=\na= \nm=audio 9 RTP/AVP 0\na=');
            expect(Object.keys(sdp)).toEqual(['0', 'v']);
            expect(sdp[0]).toEqual({ m: 'audio 9 RTP/AVP 0' });
        });

        it('should keep = and : characters in the values', () => {
            const sdp = SDP.fromString('o=a=b\na=fmtp:111 minptime=10;useinbandfec=1\na=fingerprint:sha-256 51:36:ED');
            expect(sdp.o).toBe('a=b');
            expect(sdp.fmtp).toBe('111 minptime=10;useinbandfec=1');
            expect(sdp.fingerprint).toBe('sha-256 51:36:ED');
        });

        it('should gather a repeated attribute in an array', () => {
            const sdp = SDP.fromString(
                'a=group:BUNDLE 0\na=group:LS 0\nm=audio 9 RTP/AVP 0\na=ssrc:1\na=ssrc:2\na=ssrc:3'
            );
            expect(sdp.group).toEqual(['BUNDLE 0', 'LS 0']);
            expect(sdp[0].ssrc).toEqual(['1', '2', '3']);
        });

        it('should not share an attribute between the media descriptions', () => {
            const sdp = SDP.fromString('m=audio 9 RTP/AVP 0\na=mid:0\na=sendonly\nm=video 9 RTP/AVP 96\na=mid:1');
            expect(sdp[0]).toEqual({ m: 'audio 9 RTP/AVP 0', mid: '0', sendonly: '' });
            expect(sdp[1]).toEqual({ m: 'video 9 RTP/AVP 96', mid: '1' });
        });

        it('should handle already parsed SDP', () => {
            const parsed = SDP.fromString(sampleSDP);
            const sdp = SDP.fromString(parsed);
            expect(sdp).toBe(parsed);
        });

        describe('session fingerprint', () => {
            it('should repeat it in every media description', () => {
                const sdp = SDP.fromString(
                    `v=0\na=fingerprint:${fingerprint}\nm=audio 9 RTP/AVP 0\na=mid:0\nm=video 9 RTP/AVP 96\na=mid:1\nm=application 9 DTLS/SCTP 5000`
                );
                expect(sdp.fingerprint).toBe(fingerprint);
                expect(sdp.length).toBe(3);
                for (const media of sdp) {
                    expect(media.fingerprint).toBe(fingerprint);
                }
            });

            it('should not replace the fingerprint of a media description', () => {
                const sdp = SDP.fromString(
                    'a=fingerprint:sha-256 AA\nm=audio 9 RTP/AVP 0\na=fingerprint:sha-256 BB\nm=video 9 RTP/AVP 96\nm=application 9 DTLS/SCTP 5000\na=fingerprint:sha-256 CC'
                );
                expect(sdp[0].fingerprint).toBe('sha-256 BB');
                expect(sdp[1].fingerprint).toBe('sha-256 AA');
                expect(sdp[2].fingerprint).toBe('sha-256 CC');
            });

            it('should stay on the session without media description', () => {
                const sdp = SDP.fromString('v=0\na=fingerprint:sha-256 AA');
                expect(sdp.length).toBe(0);
                expect(sdp.fingerprint).toBe('sha-256 AA');
            });

            it('should not add a fingerprint to the media descriptions when there is none', () => {
                const sdp = SDP.fromString('v=0\nm=audio 9 RTP/AVP 0\nm=video 9 RTP/AVP 96');
                expect(sdp[0]).toEqual({ m: 'audio 9 RTP/AVP 0' });
                expect(sdp[1]).toEqual({ m: 'video 9 RTP/AVP 96' });
            });

            it('should not share multiple session fingerprints between the media descriptions', () => {
                const sdp = SDP.fromString(
                    'a=fingerprint:sha-1 AA\na=fingerprint:sha-256 BB\nm=audio 9 RTP/AVP 0\nm=video 9 RTP/AVP 96'
                );
                expect(sdp.fingerprint).toEqual(['sha-1 AA', 'sha-256 BB']);
                expect(sdp[0].fingerprint).toEqual(['sha-1 AA', 'sha-256 BB']);
                expect(sdp[1].fingerprint).toEqual(['sha-1 AA', 'sha-256 BB']);

                // a change on a media description changes neither the session nor the other media description
                SDP.removeAttribute(sdp[0], 'fingerprint:sha-1 AA');
                SDP.addAttribute(sdp[1], 'fingerprint:sha-512 CC');
                expect(sdp[0].fingerprint).toBe('sha-256 BB');
                expect(sdp[1].fingerprint).toEqual(['sha-1 AA', 'sha-256 BB', 'sha-512 CC']);
                expect(sdp.fingerprint).toEqual(['sha-1 AA', 'sha-256 BB']);
            });

            it('should not use the fingerprint of a media description for the next ones', () => {
                const sdp = SDP.fromString('m=audio 9 RTP/AVP 0\na=fingerprint:sha-256 AA\nm=video 9 RTP/AVP 96');
                expect(sdp.fingerprint).toBeUndefined();
                expect(sdp[1].fingerprint).toBeUndefined();
            });
        });
    });

    describe('toString', () => {
        it('should handle empty SDP object', () => {
            expect(SDP.toString([])).toBe('');
            expect(SDP.toString({})).toBe('');
        });

        it('should handle already serialized SDP', () => {
            expect(SDP.toString(sampleSDP)).toBe(sampleSDP);
            expect(SDP.toString('')).toBe('');
        });

        it('should serialize v, o and s first whatever the order of the properties', () => {
            const sdp = SDP.toString({ t: '0 0', s: '-', 'ice-lite': '', o: '- 1 0 IN IP4 0.0.0.0', v: '0' });
            expect(sdp).toBe('v=0\no=- 1 0 IN IP4 0.0.0.0\ns=-\nt=0 0\na=ice-lite\n');
        });

        it('should handle missing optional fields', () => {
            expect(SDP.toString({ v: '0', s: '-' })).toBe('v=0\ns=-\n');
            expect(SDP.toString({ t: '0 0' })).toBe('t=0 0\n');
        });

        it('should serialize an attribute with or without value', () => {
            expect(SDP.toString({ setup: 'passive', sendonly: '' })).toBe('a=setup:passive\na=sendonly\n');
        });

        it('should serialize an array as a repeated line', () => {
            const sdp = SDP.toString({ b: ['AS:500', 'TIAS:500000'], 'rtcp-fb': ['106 nack', '106 goog-remb'] });
            expect(sdp).toBe('b=AS:500\nb=TIAS:500000\na=rtcp-fb:106 nack\na=rtcp-fb:106 goog-remb\n');
        });

        it('should serialize numeric values', () => {
            expect(SDP.toString({ v: 2, t: 0, rtcp: 9 })).toBe('v=2\nt=0\na=rtcp:9\n');
            // 0 is a value, not an attribute without value
            expect(SDP.toString({ v: 0, mid: 0 })).toBe('v=0\na=mid:0\n');
            expect(SDP.toString({ ssrc: [0, 1] })).toBe('a=ssrc:0\na=ssrc:1\n');
        });

        it('should ignore null and undefined values', () => {
            expect(SDP.toString({ v: '0', t: null, sendonly: undefined, mid: '0' })).toBe('v=0\na=mid:0\n');
        });

        it('should serialize the media descriptions after the session description', () => {
            const sdp = Object.assign(
                [
                    { m: 'audio 9 RTP/AVP 0', mid: '0' },
                    { m: 'video 9 RTP/AVP 96', mid: '1' }
                ],
                { v: '0', group: 'BUNDLE 0 1' }
            );
            expect(SDP.toString(sdp)).toBe(
                'v=0\na=group:BUNDLE 0 1\nm=audio 9 RTP/AVP 0\na=mid:0\nm=video 9 RTP/AVP 96\na=mid:1\n'
            );
        });

        it('should serialize what fromString has parsed', () => {
            expect(SDP.toString(SDP.fromString(sampleSDP))).toBe(sampleSDP + '\n');
        });

        it('should serialize with LF line endings a SDP parsed with CRLF line endings', () => {
            const sdp = SDP.fromString(sampleSDP.replace(/\n/g, '\r\n'));
            expect(SDP.toString(sdp)).toBe(sampleSDP + '\n');
        });

        it('should serialize the changes done on a parsed SDP', () => {
            const sdp = SDP.fromString('v=0\ns=-\nm=audio 9 RTP/AVP 0\na=sendonly\na=mid:0');
            sdp.v = 2;
            sdp[0].mid = 'audio';
            delete sdp[0].sendonly;
            sdp[0].recvonly = '';
            SDP.addAttribute(sdp[0], 'ssrc:1');
            SDP.addAttribute(sdp[0], 'ssrc:2');
            expect(SDP.toString(sdp)).toBe(
                'v=2\ns=-\nm=audio 9 RTP/AVP 0\na=mid:audio\na=recvonly\na=ssrc:1\na=ssrc:2\n'
            );
        });

        it('should repeat the session fingerprint in the media descriptions', () => {
            const sdp = SDP.fromString('v=0\na=fingerprint:sha-256 AA\nm=audio 9 RTP/AVP 0\nm=video 9 RTP/AVP 96');
            expect(SDP.toString(sdp)).toBe(
                'v=0\na=fingerprint:sha-256 AA\nm=audio 9 RTP/AVP 0\na=fingerprint:sha-256 AA\nm=video 9 RTP/AVP 96\na=fingerprint:sha-256 AA\n'
            );
        });
    });

    describe('detached functions', () => {
        it('should work without SDP as this', () => {
            const { fromString, toString, addAttribute, removeAttribute, parseAttribute } = SDP;

            const [sdp] = [sampleSDP].map(fromString);
            expect(sdp.length).toBe(2);
            expect(sdp[1]['rtcp-fb']).toEqual(['106 nack', '106 goog-remb']);
            expect([sdp].map(toString)).toEqual([sampleSDP + '\n']);

            expect(addAttribute(sdp[0], 'test:value')).toBe('test');
            expect(removeAttribute(sdp[0], 'test:value')).toBe('test');
            expect(parseAttribute('test:value')).toEqual({ key: 'test', value: 'value' });
        });
    });

    describe('addAttribute', () => {
        it('should add new attribute', () => {
            const sdp = SDP.fromString(sampleSDP);
            expect(SDP.addAttribute(sdp[0], 'test:value')).toBe('test');
            expect(sdp[0].test).toBe('value');
            // other media description and session are unchanged
            expect(sdp[1].test).toBeUndefined();
            expect(sdp.test).toBeUndefined();
        });

        it('should add attribute without value', () => {
            const sdp = SDP.fromString(sampleSDP);
            expect(SDP.addAttribute(sdp[0], 'test')).toBe('test');
            expect(sdp[0].test).toBe('');
        });

        it('should add attribute on the session', () => {
            const sdp = SDP.fromString(sampleSDP);
            SDP.addAttribute(sdp, 'test:value');
            expect(sdp.test).toBe('value');
            expect(sdp.length).toBe(2);
        });

        it('should gather the values of a same attribute in an array', () => {
            const media: Record<string, unknown> = {};
            SDP.addAttribute(media, 'test:value1');
            expect(media.test).toBe('value1');
            SDP.addAttribute(media, 'test:value2');
            expect(media.test).toEqual(['value1', 'value2']);
            SDP.addAttribute(media, 'test:value3');
            expect(media.test).toEqual(['value1', 'value2', 'value3']);
        });

        it('should add a value to an attribute already parsed', () => {
            const sdp = SDP.fromString(sampleSDP);
            SDP.addAttribute(sdp[0], 'rtcp-fb:111 transport-cc');
            expect(sdp[0]['rtcp-fb']).toEqual(['111 nack', '111 transport-cc']);
            SDP.addAttribute(sdp[1], 'rtcp-fb:106 transport-cc');
            expect(sdp[1]['rtcp-fb']).toEqual(['106 nack', '106 goog-remb', '106 transport-cc']);
        });

        it('should not duplicate an identical attribute', () => {
            const media: Record<string, unknown> = {};
            SDP.addAttribute(media, 'test:value');
            SDP.addAttribute(media, 'test:value');
            expect(media.test).toBe('value');

            SDP.addAttribute(media, 'flag');
            SDP.addAttribute(media, 'flag');
            expect(media.flag).toBe('');
        });

        it('should use the first : as separator and trim key and value', () => {
            const media: Record<string, unknown> = {};
            expect(SDP.addAttribute(media, ' fingerprint : sha-256 51:36:ED ')).toBe('fingerprint');
            expect(media).toEqual({ fingerprint: 'sha-256 51:36:ED' });
        });
    });

    describe('removeAttribute', () => {
        it('should remove attribute with value', () => {
            const sdp = SDP.fromString(sampleSDP);
            expect(sdp[0].setup).toBe('passive');
            expect(SDP.removeAttribute(sdp[0], 'setup')).toBe('setup');
            expect('setup' in sdp[0]).toBe(false);
            // other media description is unchanged
            expect(sdp[1].setup).toBe('passive');
        });

        it('should remove attribute without value', () => {
            const sdp = SDP.fromString(sampleSDP);
            expect(sdp[0].sendonly).toBe('');
            expect(SDP.removeAttribute(sdp[0], 'sendonly')).toBe('sendonly');
            expect('sendonly' in sdp[0]).toBe(false);
        });

        it('should remove all the values of an attribute', () => {
            const sdp = SDP.fromString(sampleSDP);
            expect(sdp[1]['rtcp-fb']).toHaveLength(2);
            expect(SDP.removeAttribute(sdp[1], 'rtcp-fb')).toBe('rtcp-fb');
            expect('rtcp-fb' in sdp[1]).toBe(false);
        });

        it('should remove attribute on the session', () => {
            const sdp = SDP.fromString(sampleSDP);
            SDP.removeAttribute(sdp, 'ice-lite');
            SDP.removeAttribute(sdp, 'group:BUNDLE 0 1');
            expect(Object.keys(sdp)).toEqual(['0', '1', 'v', 'o', 's', 't']);
        });

        it('should remove a single value from an array', () => {
            const media: Record<string, unknown> = {};
            SDP.addAttribute(media, 'test:value1');
            SDP.addAttribute(media, 'test:value2');
            SDP.addAttribute(media, 'test:value3');
            expect(SDP.removeAttribute(media, 'test:value2')).toBe('test');
            expect(media.test).toEqual(['value1', 'value3']);
        });

        it('should restore a single value when only one remains in the array', () => {
            const sdp = SDP.fromString(sampleSDP);
            SDP.removeAttribute(sdp[1], 'rtcp-fb:106 goog-remb');
            expect(sdp[1]['rtcp-fb']).toBe('106 nack');
            SDP.removeAttribute(sdp[1], 'rtcp-fb:106 nack');
            expect('rtcp-fb' in sdp[1]).toBe(false);
        });

        it('should remove the attribute when the last value of an array is removed', () => {
            const media: Record<string, unknown> = { test: ['value'] };
            expect(SDP.removeAttribute(media, 'test:value')).toBe('test');
            expect(media).toEqual({});
        });

        it('should remove a single value only when it matches', () => {
            const sdp = SDP.fromString(sampleSDP);
            expect(SDP.removeAttribute(sdp[0], 'setup:active')).toBe('setup');
            expect(sdp[0].setup).toBe('passive');
            expect(SDP.removeAttribute(sdp[0], 'setup:passive')).toBe('setup');
            expect('setup' in sdp[0]).toBe(false);
        });

        it('should keep an array without the value to remove', () => {
            const sdp = SDP.fromString(sampleSDP);
            SDP.removeAttribute(sdp[1], 'rtcp-fb:106 transport-cc');
            expect(sdp[1]['rtcp-fb']).toEqual(['106 nack', '106 goog-remb']);
        });

        it('should handle non-existent attribute', () => {
            const sdp = SDP.fromString(sampleSDP);
            const media = { ...sdp[0] };
            expect(SDP.removeAttribute(sdp[0], 'test')).toBe('test');
            expect(SDP.removeAttribute(sdp[0], 'test:value')).toBe('test');
            expect(sdp[0]).toEqual(media);
        });

        it('should trim key and value', () => {
            const media: Record<string, unknown> = { test: 'value', flag: '' };
            expect(SDP.removeAttribute(media, ' test : value ')).toBe('test');
            expect(SDP.removeAttribute(media, ' flag ')).toBe('flag');
            expect(media).toEqual({});
        });

        it('should be the opposite of addAttribute', () => {
            const sdp = SDP.fromString(sampleSDP);
            for (const attribute of ['test:value1', 'test:value2', 'flag', 'rtcp-fb:111 transport-cc']) {
                SDP.addAttribute(sdp[0], attribute);
            }
            for (const attribute of ['test:value1', 'test:value2', 'flag', 'rtcp-fb:111 transport-cc']) {
                SDP.removeAttribute(sdp[0], attribute);
            }
            expect(SDP.toString(sdp)).toBe(sampleSDP + '\n');
        });
    });

    describe('parseAttribute', () => {
        it('should parse attribute with value', () => {
            expect(SDP.parseAttribute('test:value')).toEqual({ key: 'test', value: 'value' });
        });

        it('should parse attribute without value', () => {
            expect(SDP.parseAttribute('test')).toEqual({ key: 'test', value: undefined });
        });

        it('should parse attribute with an empty value', () => {
            expect(SDP.parseAttribute('test:')).toEqual({ key: 'test', value: '' });
        });

        it('should use only the first : as separator', () => {
            expect(SDP.parseAttribute('fingerprint:sha-256 51:36:ED')).toEqual({
                key: 'fingerprint',
                value: 'sha-256 51:36:ED'
            });
        });

        it('should trim key and value', () => {
            expect(SDP.parseAttribute('  test  :  value 1  ')).toEqual({ key: 'test', value: 'value 1' });
            expect(SDP.parseAttribute('  test  ')).toEqual({ key: 'test', value: undefined });
        });
    });
});
