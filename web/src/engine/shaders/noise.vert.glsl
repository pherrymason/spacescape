/*
 * Spacescape Noise Vertex Shader
 *
 * This shader is part of Spacescape
 * For the latest info, see http://alexcpeterson.com/spacescape
 *
 * The MIT License
 * Copyright (c) 2010 Alex Peterson
 */

precision highp float;

varying vec3 vertexPos;

void main() {
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    vertexPos = normalize(position);
}
