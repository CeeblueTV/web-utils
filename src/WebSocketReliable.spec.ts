/**
 * Copyright 2024 Ceeblue B.V.
 * This file is part of https://github.com/CeeblueTV/web-utils which is released under GNU Affero General Public License.
 * See file LICENSE or go to https://spdx.org/licenses/AGPL-3.0-or-later.html for full license details.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { LogLevel } from './Log';
import type * as Util from './Util';
import { WebSocketReliable } from './WebSocketReliable';

// Clock used by the byte rates, to get deterministic values
const clock = vi.hoisted(() => ({ now: 0 }));
vi.mock('./Util', async importOriginal => ({
    ...(await importOriginal<typeof Util>()),
    time: () => clock.now
}));

/**
 * WebSocket double which behaves like a browser WebSocket for what WebSocketReliable uses:
 * it throws when the url is invalid, or when a message is sent while the socket is not open
 */
class FakeWebSocket {
    static instances: FakeWebSocket[] = [];

    extensions = '';
    protocol = '';
    readyState = 0; // CONNECTING
    bufferedAmount = 0;
    binaryType = 'blob';
    onopen: (() => void) | null = null;
    onclose: ((event: CloseEvent) => void) | null = null;
    onmessage: ((event: MessageEvent) => void) | null = null;
    url: string;
    send = vi.fn((_message: unknown) => {
        if (this.readyState !== 1) {
            throw Error('InvalidStateError');
        }
    });
    close = vi.fn(() => {
        this.readyState = 3; // CLOSED
    });

    constructor(
        url: string | URL,
        public protocols?: string | string[]
    ) {
        this.url = url.toString();
        if (!this.url.startsWith('ws')) {
            throw SyntaxError('Invalid url ' + this.url);
        }
        FakeWebSocket.instances.push(this);
    }

    /**
     * Connection is established
     */
    accept() {
        this.readyState = 1; // OPEN
        this.onopen!();
    }

    /**
     * Message received from the server
     */
    receive(data: string | ArrayBuffer) {
        this.onmessage!({ data } as MessageEvent);
    }

    /**
     * Connection closed by the server or by the network
     */
    disconnect(code: number, reason: string = '') {
        this.readyState = 3; // CLOSED
        this.onclose!({ code, reason } as CloseEvent);
    }
}

describe('WebSocketReliable', () => {
    const url = 'ws://example.com/path';

    /**
     * @returns the last WebSocket created
     */
    function socket(): FakeWebSocket {
        return FakeWebSocket.instances[FakeWebSocket.instances.length - 1];
    }

    /**
     * Create a WebSocketReliable with a onClose event which does not log
     */
    function connect(opened: boolean = true): { ws: WebSocketReliable; onClose: ReturnType<typeof vi.fn> } {
        const ws = new WebSocketReliable(url);
        const onClose = vi.fn();
        ws.onClose = onClose;
        if (opened) {
            socket().accept();
        }
        return { ws, onClose };
    }

    beforeEach(() => {
        clock.now = 0;
        FakeWebSocket.instances = [];
        vi.stubGlobal('WebSocket', FakeWebSocket);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    describe('constructor', () => {
        it('should create an unconnected instance without URL', () => {
            const ws = new WebSocketReliable();
            expect(FakeWebSocket.instances).toHaveLength(0);
            expect(ws.closed).toBe(true);
            expect(ws.opened).toBe(false);
            expect(ws.readyState).toBe(3);
            expect(ws.url).toBe('');
            expect(ws.extensions).toBe('');
            expect(ws.protocol).toBe('');
            expect(ws.bufferedAmount).toBe(0);
            expect(ws.queueing).toEqual([]);
            expect(ws.binaryType).toBe('arraybuffer');
        });

        it('should start the connection with an URL', () => {
            const ws = new WebSocketReliable(url);
            expect(FakeWebSocket.instances).toHaveLength(1);
            expect(socket().url).toBe(url);
            expect(socket().protocols).toBeUndefined();
            expect(ws.url).toBe(url);
            expect(ws.closed).toBe(false);
            expect(ws.opened).toBe(false);
            expect(ws.readyState).toBe(0);
        });

        it('should accept an URL object and protocols', () => {
            const ws = new WebSocketReliable(new URL(url), ['json', 'binary']);
            expect(socket().url).toBe(url);
            expect(socket().protocols).toEqual(['json', 'binary']);
            expect(ws.url).toBe(url);
        });

        it('should receive binary messages as ArrayBuffer', () => {
            new WebSocketReliable(url);
            expect(socket().binaryType).toBe('arraybuffer');
        });
    });

    describe('open', () => {
        it('should start a delayed connection and return this', () => {
            const ws = new WebSocketReliable();
            expect(ws.open(url, 'json')).toBe(ws);
            expect(FakeWebSocket.instances).toHaveLength(1);
            expect(socket().url).toBe(url);
            expect(socket().protocols).toBe('json');
            expect(ws.closed).toBe(false);
            expect(ws.opened).toBe(false);
        });

        it('should fire onOpen when the connection is established', () => {
            const ws = new WebSocketReliable(url);
            const onOpen = vi.fn(() => {
                // state is already updated in the event
                expect(ws.opened).toBe(true);
                expect(ws.closed).toBe(false);
            });
            const subscriber = vi.fn();
            ws.onOpen = onOpen;
            ws.on('open', subscriber);
            expect(ws.opened).toBe(false);

            socket().accept();
            expect(ws.opened).toBe(true);
            expect(ws.closed).toBe(false);
            expect(onOpen).toHaveBeenCalledTimes(1);
            expect(subscriber).toHaveBeenCalledTimes(1);
        });

        it('should give the properties negotiated by the server', () => {
            const ws = new WebSocketReliable(url);
            socket().extensions = 'permessage-deflate';
            socket().protocol = 'json';
            socket().accept();
            expect(ws.extensions).toBe('permessage-deflate');
            expect(ws.protocol).toBe('json');
            expect(ws.readyState).toBe(1);
        });

        it('should stay closed when the WebSocket creation fails', () => {
            const ws = new WebSocketReliable();
            expect(() => ws.open('http://example.com')).toThrow('Invalid url');
            expect(ws.closed).toBe(true);
            expect(ws.opened).toBe(false);
            expect(() => ws.send('Hello')).toThrow('Open socket before to send data');
            expect(ws.queueing).toEqual([]);

            // and can be opened with a valid url
            ws.open(url);
            expect(FakeWebSocket.instances).toHaveLength(1);
            expect(ws.closed).toBe(false);
        });

        it('should allow a reconnection after a close', () => {
            const { ws, onClose } = connect();
            const first = socket();
            first.disconnect(1006);
            expect(onClose).toHaveBeenCalledTimes(1);
            expect(ws.closed).toBe(true);

            const onOpen = vi.fn();
            const onMessage = vi.fn();
            ws.onOpen = onOpen;
            ws.onMessage = onMessage;
            ws.open(url);
            expect(FakeWebSocket.instances).toHaveLength(2);
            expect(socket()).not.toBe(first);
            expect(ws.closed).toBe(false);
            expect(ws.opened).toBe(false);

            // messages are queued again while connecting
            ws.send('Hello');
            expect(socket().send).not.toHaveBeenCalled();
            socket().accept();
            expect(onOpen).toHaveBeenCalledTimes(1);
            expect(socket().send).toHaveBeenCalledWith('Hello');
            expect(first.send).not.toHaveBeenCalled();

            socket().receive('World');
            expect(onMessage).toHaveBeenCalledWith('World');

            socket().disconnect(1000);
            expect(onClose).toHaveBeenCalledTimes(2);
        });
    });

    describe('open on a socket not closed', () => {
        /**
         * Intercept the logs of the socket, nothing is displayed
         */
        function interceptLogs(ws: WebSocketReliable): Array<{ level: LogLevel; args: unknown[] }> {
            const logs: Array<{ level: LogLevel; args: unknown[] }> = [];
            ws.log.on = (level, args) => {
                logs.push({ level, args: args.slice() });
                args.length = 0;
            };
            return logs;
        }

        afterEach(() => {
            vi.useRealTimers();
        });

        it('should refuse to open a socket already connected', () => {
            const { ws, onClose } = connect();
            const logs = interceptLogs(ws);
            const otherUrl = 'ws://other.com/';

            expect(ws.open(otherUrl)).toBe(ws);
            expect(logs).toEqual([
                {
                    level: LogLevel.ERROR,
                    args: [`WebSocketReliable is already opened on ${url}, close it before to open ${otherUrl}`]
                }
            ]);
            // nothing has changed, current connection is kept and no event is fired
            expect(FakeWebSocket.instances).toHaveLength(1);
            expect(socket().close).not.toHaveBeenCalled();
            expect(onClose).not.toHaveBeenCalled();
            expect(ws.url).toBe(url);
            expect(ws.opened).toBe(true);
            expect(ws.closed).toBe(false);

            ws.send('Hello');
            expect(socket().send).toHaveBeenCalledWith('Hello');
        });

        it('should refuse to open a socket which is connecting', () => {
            const { ws, onClose } = connect(false);
            const logs = interceptLogs(ws);
            ws.send('Hello');

            ws.open(url);
            expect(logs).toHaveLength(1);
            expect(logs[0].level).toBe(LogLevel.ERROR);
            expect(FakeWebSocket.instances).toHaveLength(1);
            expect(onClose).not.toHaveBeenCalled();
            // messages stay queued for the connection in progress
            expect(ws.queueing).toEqual(['Hello']);

            socket().accept();
            expect(ws.opened).toBe(true);
            expect(socket().send.mock.calls).toEqual([['Hello']]);
        });

        it('should refuse without trying to create a WebSocket', () => {
            const { ws } = connect();
            const logs = interceptLogs(ws);
            // an invalid url throws only when the socket is closed
            expect(() => ws.open('http://example.com')).not.toThrow();
            expect(logs).toHaveLength(1);
            expect(ws.opened).toBe(true);
        });

        it('should open another connection after a close', () => {
            const { ws, onClose } = connect();
            const first = socket();
            const logs = interceptLogs(ws);
            const otherUrl = 'ws://other.com/';

            ws.close();
            ws.open(otherUrl);
            expect(logs).toEqual([]);
            expect(onClose).toHaveBeenCalledTimes(1);
            expect(onClose).toHaveBeenCalledWith(undefined);
            expect(first.close).toHaveBeenCalledTimes(1);
            expect(FakeWebSocket.instances).toHaveLength(2);
            expect(ws.url).toBe(otherUrl);
            expect(ws.closed).toBe(false);
            expect(ws.opened).toBe(false);

            socket().accept();
            ws.send('Hello');
            expect(socket().send).toHaveBeenCalledWith('Hello');
            expect(first.send).not.toHaveBeenCalled();
        });

        it('should reopen from onClose after a disconnection', () => {
            const { ws, onClose } = connect();
            const first = socket();
            const logs = interceptLogs(ws);
            // immediate reconnection on close
            onClose.mockImplementation(() => ws.open(url));

            first.disconnect(1006);
            expect(logs).toEqual([]);
            expect(onClose).toHaveBeenCalledTimes(1);
            expect(FakeWebSocket.instances).toHaveLength(2);
            expect(socket().close).not.toHaveBeenCalled();
            expect(ws.closed).toBe(false);
            expect(ws.opened).toBe(false);

            socket().accept();
            expect(ws.opened).toBe(true);
        });

        it('should queue the messages sent from onClose after a reopen', () => {
            const { ws, onClose } = connect();
            // immediate reconnection on close, with a message sent and a flush before the connection is established
            onClose.mockImplementation(() => {
                ws.open(url);
                expect(ws.opened).toBe(false);
                ws.send('Hello');
                ws.flush();
            });

            socket().disconnect(1006);
            expect(onClose).toHaveBeenCalledTimes(1);
            expect(FakeWebSocket.instances).toHaveLength(2);
            expect(socket().send).not.toHaveBeenCalled();
            expect(ws.queueing).toEqual(['Hello']);

            socket().accept();
            expect(socket().send.mock.calls).toEqual([['Hello']]);
            expect(ws.queueing).toEqual([]);
        });

        it('should not loop with a handler which reconnects on every close', () => {
            vi.useFakeTimers();
            const { ws, onClose } = connect();
            const logs = interceptLogs(ws);
            // reconnection one second after any close, with or without error
            onClose.mockImplementation(() => setTimeout(() => ws.open(url), 1000));

            // an open on the connected socket fires no close, so no reconnection
            ws.open(url);
            vi.advanceTimersByTime(10000);
            expect(onClose).not.toHaveBeenCalled();
            expect(FakeWebSocket.instances).toHaveLength(1);
            expect(logs).toHaveLength(1);

            // change of connection: the reconnection scheduled by the close is refused, the new connection is kept
            const otherUrl = 'ws://other.com/';
            ws.close();
            ws.open(otherUrl);
            socket().accept();
            vi.advanceTimersByTime(10000);
            expect(onClose).toHaveBeenCalledTimes(1);
            expect(FakeWebSocket.instances).toHaveLength(2);
            expect(socket().close).not.toHaveBeenCalled();
            expect(ws.url).toBe(otherUrl);
            expect(ws.opened).toBe(true);
            expect(logs).toHaveLength(2);
        });
    });

    describe('disconnection', () => {
        it('should report a connection failure with its reason', () => {
            const { ws, onClose } = connect(false);
            socket().disconnect(1006, 'Connection refused');
            expect(ws.closed).toBe(true);
            expect(ws.opened).toBe(false);
            expect(onClose).toHaveBeenCalledTimes(1);
            expect(onClose).toHaveBeenCalledWith({
                type: 'WebSocketReliableError',
                name: 'Connection failed',
                url,
                reason: 'Connection refused'
            });
        });

        it('should report a connection failure with the code when there is no reason', () => {
            const { onClose } = connect(false);
            socket().disconnect(1006);
            expect(onClose).toHaveBeenCalledWith({
                type: 'WebSocketReliableError',
                name: 'Connection failed',
                url,
                reason: '1006'
            });
        });

        it('should report a connection failure even with a normal close code', () => {
            const { onClose } = connect(false);
            socket().disconnect(1000);
            expect(onClose).toHaveBeenCalledWith({
                type: 'WebSocketReliableError',
                name: 'Connection failed',
                url,
                reason: '1000'
            });
        });

        it.each([1000, 1005])('should report a server shutdown on a close with code %i', code => {
            const { ws, onClose } = connect();
            socket().disconnect(code, 'bye');
            expect(ws.closed).toBe(true);
            expect(ws.opened).toBe(false);
            expect(onClose).toHaveBeenCalledTimes(1);
            expect(onClose).toHaveBeenCalledWith({
                type: 'WebSocketReliableError',
                name: 'Server shutdown',
                url
            });
        });

        it('should report a socket disconnection with its reason', () => {
            const { ws, onClose } = connect();
            socket().disconnect(1011, 'Internal error');
            expect(ws.closed).toBe(true);
            expect(onClose).toHaveBeenCalledTimes(1);
            expect(onClose).toHaveBeenCalledWith({
                type: 'WebSocketReliableError',
                name: 'Socket disconnection',
                url,
                reason: 'Internal error'
            });
        });

        it('should report a socket disconnection with the code when there is no reason', () => {
            const { onClose } = connect();
            socket().disconnect(1006);
            expect(onClose).toHaveBeenCalledWith({
                type: 'WebSocketReliableError',
                name: 'Socket disconnection',
                url,
                reason: '1006'
            });
        });

        it('should use the url passed to open in the error', () => {
            const ws = new WebSocketReliable();
            const onClose = vi.fn();
            ws.onClose = onClose;
            ws.open(new URL(url));
            socket().disconnect(1006);
            expect(onClose.mock.calls[0][0].url).toBe(url);
        });

        it('should allow to know in onClose if the socket was connected', () => {
            const states: boolean[] = [];
            let ws = new WebSocketReliable(url);
            ws.onClose = () => states.push(ws.opened, ws.closed);
            socket().disconnect(1006);

            ws = new WebSocketReliable(url);
            ws.onClose = () => states.push(ws.opened, ws.closed);
            socket().accept();
            socket().disconnect(1006);

            // [opened, closed] while connecting, then while connected
            expect(states).toEqual([false, true, true, true]);
            expect(ws.opened).toBe(false);
        });

        it('should release the socket', () => {
            const { ws } = connect();
            const closed = socket();
            closed.disconnect(1006);
            expect(closed.close).toHaveBeenCalledTimes(1);
            // no more event can be received from this socket
            expect(closed.onopen).toBeNull();
            expect(closed.onmessage).toBeNull();
            expect(closed.onclose).toBeNull();
            // properties stay readable
            expect(ws.url).toBe(url);
            expect(ws.readyState).toBe(3);
        });
    });

    describe('close', () => {
        it('should close the connection without error', () => {
            const { ws, onClose } = connect();
            const subscriber = vi.fn();
            ws.on('close', subscriber);

            ws.close();
            expect(socket().close).toHaveBeenCalledTimes(1);
            expect(ws.closed).toBe(true);
            expect(ws.opened).toBe(false);
            expect(onClose).toHaveBeenCalledTimes(1);
            expect(onClose).toHaveBeenCalledWith(undefined);
            expect(subscriber).toHaveBeenCalledWith(undefined);
        });

        it('should close a connection not yet established', () => {
            const { ws, onClose } = connect(false);
            ws.close();
            expect(socket().close).toHaveBeenCalledTimes(1);
            expect(ws.closed).toBe(true);
            expect(onClose).toHaveBeenCalledWith(undefined);
        });

        it('should pass the error to onClose', () => {
            const { ws, onClose } = connect();
            const error = { type: 'WebSocketReliableError', name: 'Server shutdown', url } as const;
            ws.close(error);
            expect(onClose).toHaveBeenCalledWith(error);
        });

        it('should fire onClose only once', () => {
            const { ws, onClose } = connect();
            ws.close();
            ws.close();
            expect(onClose).toHaveBeenCalledTimes(1);
            expect(socket().close).toHaveBeenCalledTimes(1);

            // the close event of the socket is not listened anymore
            expect(socket().onclose).toBeNull();
        });

        it('should do nothing on an instance never opened', () => {
            const ws = new WebSocketReliable();
            const onClose = vi.fn();
            ws.onClose = onClose;
            ws.close();
            expect(onClose).not.toHaveBeenCalled();
            expect(ws.closed).toBe(true);
        });

        it('should not receive message anymore', () => {
            const { ws } = connect();
            const onMessage = vi.fn();
            ws.onMessage = onMessage;
            ws.close();
            expect(socket().onmessage).toBeNull();
            expect(socket().onopen).toBeNull();
        });

        it('should drop the queued messages', () => {
            const { ws } = connect(false);
            ws.send('Hello').send('World');
            expect(ws.bufferedAmount).toBe(10);
            ws.close();
            expect(ws.queueing).toEqual([]);
            expect(ws.bufferedAmount).toBe(0);
            expect(socket().send).not.toHaveBeenCalled();
        });

        it('should reset the state even if onClose throws', () => {
            const { ws, onClose } = connect();
            onClose.mockImplementationOnce(() => {
                throw Error('onClose failure');
            });
            expect(() => ws.close()).toThrow('onClose failure');
            expect(ws.closed).toBe(true);
            expect(ws.opened).toBe(false);

            // the next connection queues the messages until it is established
            ws.open(url);
            ws.send('Hello');
            expect(socket().send).not.toHaveBeenCalled();
            expect(ws.queueing).toEqual(['Hello']);
            socket().accept();
            expect(socket().send.mock.calls).toEqual([['Hello']]);
        });

        it('should log the error by default', () => {
            const ws = new WebSocketReliable(url);
            const logs: Array<{ level: LogLevel; args: unknown[] }> = [];
            ws.log.on = (level, args) => {
                logs.push({ level, args: args.slice() });
                args.length = 0; // intercept the log, nothing is displayed
            };

            socket().disconnect(1006, 'Connection refused');
            expect(logs).toEqual([
                {
                    level: LogLevel.ERROR,
                    args: [
                        'onClose',
                        { type: 'WebSocketReliableError', name: 'Connection failed', url, reason: 'Connection refused' }
                    ]
                }
            ]);

            logs.length = 0;
            ws.open(url);
            ws.close();
            expect(logs).toEqual([{ level: LogLevel.INFO, args: ['onClose'] }]);
        });
    });

    describe('message reception', () => {
        it('should fire onMessage with a text message', () => {
            const { ws } = connect();
            const onMessage = vi.fn();
            const subscriber = vi.fn();
            ws.onMessage = onMessage;
            ws.on('message', subscriber);

            socket().receive('Hello');
            expect(onMessage).toHaveBeenCalledTimes(1);
            expect(onMessage).toHaveBeenCalledWith('Hello');
            expect(subscriber).toHaveBeenCalledWith('Hello');
        });

        it('should fire onMessage with a binary message', () => {
            const { ws } = connect();
            const onMessage = vi.fn();
            ws.onMessage = onMessage;

            const data = new Uint8Array([1, 2, 3]).buffer;
            socket().receive(data);
            expect(onMessage).toHaveBeenCalledTimes(1);
            expect(onMessage.mock.calls[0][0]).toBe(data);
        });

        it('should fire onMessage for every message in the reception order', () => {
            const { ws } = connect();
            const messages: unknown[] = [];
            ws.onMessage = (message: unknown) => messages.push(message);
            socket().receive('1');
            socket().receive('');
            socket().receive('3');
            expect(messages).toEqual(['1', '', '3']);
        });
    });

    describe('send', () => {
        it('should throw on an instance never opened', () => {
            const ws = new WebSocketReliable();
            expect(() => ws.send('Hello')).toThrow('Open socket before to send data');
            expect(() => ws.send('Hello', true)).toThrow('Open socket before to send data');
            expect(ws.queueing).toEqual([]);
        });

        it('should throw after a close', () => {
            const { ws } = connect();
            ws.close();
            expect(() => ws.send('Hello')).toThrow('Open socket before to send data');
            expect(socket().send).not.toHaveBeenCalled();
        });

        it('should throw after a disconnection', () => {
            const { ws } = connect();
            socket().disconnect(1006);
            expect(() => ws.send('Hello')).toThrow('Open socket before to send data');
        });

        it('should send immediately when connected and return this', () => {
            const { ws } = connect();
            const data = new Uint8Array([1, 2, 3]);
            expect(ws.send('Hello')).toBe(ws);
            expect(ws.send(data)).toBe(ws);
            expect(socket().send.mock.calls).toEqual([['Hello'], [data]]);
            expect(ws.queueing).toEqual([]);
            expect(ws.bufferedAmount).toBe(0);
        });

        it('should queue the messages while connecting', () => {
            const { ws } = connect(false);
            const data = new Uint8Array([1, 2, 3]);
            expect(ws.send('Hello')).toBe(ws);
            ws.send(data).send(data.buffer);
            expect(socket().send).not.toHaveBeenCalled();
            expect(ws.queueing).toEqual(['Hello', data, data.buffer]);
            // 5 characters + 3 bytes + 3 bytes
            expect(ws.bufferedAmount).toBe(11);
        });

        it('should send the queued messages in order when the connection is established', () => {
            const { ws } = connect(false);
            const sent: unknown[] = [];
            ws.onOpen = () => sent.push(...socket().send.mock.calls.map(args => args[0]));
            ws.send('1').send('2').send('3');

            socket().accept();
            // already sent when onOpen is fired
            expect(sent).toEqual(['1', '2', '3']);
            expect(socket().send).toHaveBeenCalledTimes(3);
            expect(ws.queueing).toEqual([]);
            expect(ws.bufferedAmount).toBe(0);

            ws.send('4');
            expect(socket().send).toHaveBeenLastCalledWith('4');
        });

        it('should queue the message on demand when connected', () => {
            const { ws } = connect();
            ws.send('1', true).send('2', true);
            expect(socket().send).not.toHaveBeenCalled();
            expect(ws.queueing).toEqual(['1', '2']);
            expect(ws.bufferedAmount).toBe(2);

            // a message not queued is sent before the queued ones
            ws.send('3');
            expect(socket().send.mock.calls).toEqual([['3']]);
            expect(ws.queueing).toEqual(['1', '2']);
        });

        it('should add the bytes buffered by the socket to bufferedAmount', () => {
            const { ws } = connect();
            socket().bufferedAmount = 100;
            expect(ws.bufferedAmount).toBe(100);
            ws.send('Hello', true);
            expect(ws.bufferedAmount).toBe(105);
        });
    });

    describe('flush', () => {
        it('should send the queued messages in order', () => {
            const { ws } = connect();
            ws.send('1', true).send('2', true).send('3', true);
            ws.flush();
            expect(socket().send.mock.calls).toEqual([['1'], ['2'], ['3']]);
            expect(ws.queueing).toEqual([]);
            expect(ws.bufferedAmount).toBe(0);

            // nothing more to send
            ws.flush();
            expect(socket().send).toHaveBeenCalledTimes(3);
        });

        it('should allow to remove a queued message before to send it', () => {
            const { ws } = connect();
            ws.send('1', true).send('2', true).send('3', true);
            ws.queueing.splice(1, 1);
            ws.flush();
            expect(socket().send.mock.calls).toEqual([['1'], ['3']]);
        });

        it('should keep the queued messages while connecting', () => {
            const { ws } = connect(false);
            ws.send('1').send('2');
            ws.flush();
            expect(socket().send).not.toHaveBeenCalled();
            expect(ws.queueing).toEqual(['1', '2']);
            expect(ws.bufferedAmount).toBe(2);

            socket().accept();
            expect(socket().send.mock.calls).toEqual([['1'], ['2']]);
        });

        it('should do nothing on an instance never opened', () => {
            const ws = new WebSocketReliable();
            expect(() => ws.flush()).not.toThrow();
            expect(ws.queueing).toEqual([]);
        });

        it('should do nothing after a close', () => {
            const { ws } = connect();
            ws.send('1', true);
            ws.close();
            ws.flush();
            expect(socket().send).not.toHaveBeenCalled();
        });
    });

    describe('byte rates', () => {
        it('should be 0 without any message', () => {
            const { ws } = connect();
            clock.now = 1000;
            expect(ws.recvByteRate).toBe(0);
            expect(ws.sendByteRate).toBe(0);
        });

        it('should measure the bytes received', () => {
            const { ws } = connect();
            socket().receive('Hello'); // 5 characters
            socket().receive(new Uint8Array(95).buffer); // 95 bytes
            clock.now = 1000;
            expect(ws.recvByteRate).toBe(100);
            expect(ws.sendByteRate).toBe(0);
        });

        it('should measure the bytes sent', () => {
            const { ws } = connect();
            ws.send('Hello'); // 5 characters
            ws.send(new Uint8Array(45)); // 45 bytes
            ws.send(new Uint8Array(50).buffer); // 50 bytes
            clock.now = 1000;
            expect(ws.sendByteRate).toBe(100);
            expect(ws.recvByteRate).toBe(0);
        });

        it('should measure the bytes sent only when they are really sent', () => {
            const { ws } = connect(false);
            ws.send(new Uint8Array(100));
            clock.now = 500;
            expect(ws.sendByteRate).toBe(0);

            socket().accept();
            clock.now = 1000;
            // 100 bytes sent during the last second
            expect(ws.sendByteRate).toBe(100);
        });
    });
});
