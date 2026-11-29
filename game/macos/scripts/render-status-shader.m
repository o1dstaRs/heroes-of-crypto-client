#define GL_SILENCE_DEPRECATION
#import <AppKit/AppKit.h>
#import <ImageIO/ImageIO.h>
#import <OpenGL/OpenGL.h>
#import <OpenGL/gl3.h>

static GLuint compileShader(GLenum type, NSString *source) {
    GLuint shader = glCreateShader(type);
    const char *code = source.UTF8String;
    glShaderSource(shader, 1, &code, NULL);
    glCompileShader(shader);
    GLint compiled;
    glGetShaderiv(shader, GL_COMPILE_STATUS, &compiled);
    if (compiled) return shader;
    char log[4096] = {0};
    glGetShaderInfoLog(shader, sizeof(log), NULL, log);
    fprintf(stderr, "%s\n", log);
    return 0;
}

static GLuint linkShader(NSString *source) {
    // Both Pixi's GLSL ES fragment and desktop GLSL use the same body. A fullscreen triangle supplies the unit UVs.
    NSString *vertex = @"#version 150\n"
        "out vec2 vUV; out vec2 vBodyCoord; out vec2 vTextureCoord; out vec4 vColor;\n"
        "uniform mat3 uInputMatrix;\n"
        "void main() {\n"
        "  vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);\n"
        "  vUV = vec2(.5 + p.x * .5, .5 - p.y * .5); vBodyCoord = vUV; vColor = vec4(1.);\n"
        "  vTextureCoord = (uInputMatrix * vec3(vUV, 1.)).xy;\n"
        "  gl_Position = vec4(p, 0., 1.);\n"
        "}\n";
    NSString *fragment = [source stringByReplacingOccurrencesOfString:@"#version 300 es" withString:@"#version 150"];
    GLuint v = compileShader(GL_VERTEX_SHADER, vertex);
    GLuint f = compileShader(GL_FRAGMENT_SHADER, fragment);
    if (!v || !f) return 0;
    GLuint program = glCreateProgram();
    glAttachShader(program, v);
    glAttachShader(program, f);
    glLinkProgram(program);
    GLint linked;
    glGetProgramiv(program, GL_LINK_STATUS, &linked);
    if (linked) return program;
    char log[4096] = {0};
    glGetProgramInfoLog(program, sizeof(log), NULL, log);
    fprintf(stderr, "%s\n", log);
    return 0;
}

static GLuint uploadTexture(GLsizei width, GLsizei height, const void *pixels) {
    GLuint texture;
    glGenTextures(1, &texture);
    glBindTexture(GL_TEXTURE_2D, texture);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_LINEAR);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE);
    glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, width, height, 0, GL_RGBA, GL_UNSIGNED_BYTE, pixels);
    return texture;
}

static GLuint loadArtwork(NSURL *url, CGColorSpaceRef colorSpace) {
    CGImageSourceRef source = CGImageSourceCreateWithURL((__bridge CFURLRef)url, NULL);
    if (!source) return 0;
    CGImageRef art = CGImageSourceCreateImageAtIndex(source, 0, NULL);
    CFRelease(source);
    if (!art) return 0;
    size_t width = CGImageGetWidth(art), height = CGImageGetHeight(art);
    CGContextRef bitmap = CGBitmapContextCreate(NULL, width, height, 8, width * 4, colorSpace,
                                                kCGImageAlphaPremultipliedLast | kCGBitmapByteOrder32Big);
    if (!bitmap) {
        CGImageRelease(art);
        return 0;
    }
    CGContextDrawImage(bitmap, CGRectMake(0, 0, width, height), art);
    GLuint texture = uploadTexture((GLsizei)width, (GLsizei)height, CGBitmapContextGetData(bitmap));
    CGContextRelease(bitmap);
    CGImageRelease(art);
    return texture;
}

static void setUniform(GLuint program, NSString *name, id value) {
    GLint location = glGetUniformLocation(program, name.UTF8String);
    if (location < 0) return;
    if ([value isKindOfClass:NSNumber.class]) {
        glUniform1f(location, [value floatValue]);
        return;
    }
    NSArray<NSNumber *> *components = value;
    GLfloat values[9];
    if (components.count < 1 || components.count > 9) return;
    for (NSUInteger i = 0; i < components.count; i++) values[i] = components[i].floatValue;
    switch (components.count) {
        case 1: glUniform1fv(location, 1, values); break;
        case 2: glUniform2fv(location, 1, values); break;
        case 3: glUniform3fv(location, 1, values); break;
        case 4: glUniform4fv(location, 1, values); break;
        case 9: glUniformMatrix3fv(location, 1, GL_FALSE, values); break;
    }
}

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        if (argc != 6 && argc != 7) return 1;
        NSArray<NSDictionary *> *frames = nil;
        NSDictionary<NSString *, NSDictionary *> *samplers = nil;
        int tile = 192;
        if (argc == 7) {
            NSData *data = [NSData dataWithContentsOfFile:@(argv[6])];
            if (!data) return 1;
            id config = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
            tile = 256;
            if ([config isKindOfClass:NSDictionary.class]) {
                NSDictionary *options = config;
                frames = options[@"frames"];
                samplers = options[@"samplers"];
                if (options[@"tile"]) tile = [options[@"tile"] intValue];
            } else {
                frames = config;
            }
            if (![frames isKindOfClass:NSArray.class] || frames.count == 0) return 1;
        }
        const int cols = atoi(argv[4]), rows = atoi(argv[5]);
        if (cols < 1 || rows < 1 || cols > 16 || rows > 16 || tile < 1 || tile > 768) return 1;
        const int frameCount = frames ? (int)frames.count : cols * rows;
        if (frameCount > cols * rows) return 1;
        const int width = cols * tile, height = rows * tile, pitch = width * 4;
        CGLPixelFormatAttribute attrs[] = {kCGLPFAOpenGLProfile, (CGLPixelFormatAttribute)kCGLOGLPVersion_3_2_Core, 0};
        CGLPixelFormatObj format;
        CGLContextObj context;
        GLint count;
        CGLError error = CGLChoosePixelFormat(attrs, &format, &count);
        if (!error) {
            error = CGLCreateContext(format, NULL, &context);
            CGLReleasePixelFormat(format);
        }
        if (!error) error = CGLSetCurrentContext(context);
        if (error) {
            fprintf(stderr, "%s\n", CGLErrorString(error));
            return 1;
        }

        NSString *source = [NSString stringWithContentsOfFile:@(argv[1]) encoding:NSUTF8StringEncoding error:nil];
        if (!source) return 1;
        GLuint program = linkShader(source);
        if (!program) return 1;
        CGColorSpaceRef colorSpace = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
        GLuint artwork = loadArtwork([NSURL fileURLWithPath:@(argv[2])], colorSpace);
        if (!artwork) return 1;
        GLuint framebuffer, atlas, triangle;
        glGenFramebuffers(1, &framebuffer);
        glBindFramebuffer(GL_FRAMEBUFFER, framebuffer);
        glGenTextures(1, &atlas);
        glBindTexture(GL_TEXTURE_2D, atlas);
        glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, width, height, 0, GL_RGBA, GL_UNSIGNED_BYTE, NULL);
        glFramebufferTexture2D(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, atlas, 0);
        if (glCheckFramebufferStatus(GL_FRAMEBUFFER) != GL_FRAMEBUFFER_COMPLETE) return 1;
        glGenVertexArrays(1, &triangle);
        glBindVertexArray(triangle);
        glUseProgram(program);
        glBindTexture(GL_TEXTURE_2D, artwork);
        if (frames) {
            glUniform1i(glGetUniformLocation(program, "uTexture"), 0);
            glUniform1i(glGetUniformLocation(program, "uAtlas"), 0);
            const GLfloat identity[9] = {1, 0, 0, 0, 1, 0, 0, 0, 1};
            glUniformMatrix3fv(glGetUniformLocation(program, "uInputMatrix"), 1, GL_FALSE, identity);
            glUniform4f(glGetUniformLocation(program, "uInputClamp"), 0, 0, 1, 1);
            GLint unit = 1;
            for (NSString *name in samplers) {
                NSDictionary *sampler = samplers[name];
                GLsizei w = [sampler[@"width"] intValue], h = [sampler[@"height"] intValue];
                NSData *bytes = [NSData dataWithContentsOfFile:sampler[@"path"]];
                if (!bytes || w <= 0 || h <= 0 || bytes.length != (NSUInteger)w * h * 4) return 1;
                glActiveTexture((GLenum)(GL_TEXTURE0 + unit));
                // Palette and geometry lookups use straight RGBA bytes, including the alpha channel.
                uploadTexture(w, h, bytes.bytes);
                glUniform1i(glGetUniformLocation(program, name.UTF8String), unit++);
            }
        } else {
            glUniform1i(glGetUniformLocation(program, "uEyes"), 0);
        }
        GLint age = frames ? -1 : glGetUniformLocation(program, "uAge");
        glClearColor(0, 0, 0, 0);
        glClear(GL_COLOR_BUFFER_BIT);
        for (int frame = 0; frame < frameCount; frame++) {
            glViewport((frame % cols) * tile, height - (frame / cols + 1) * tile, tile, tile);
            glUniform1f(age, (float)frame / (float)frameCount);
            if (frames) {
                NSDictionary *uniforms = frames[frame];
                for (NSString *name in uniforms) setUniform(program, name, uniforms[name]);
            }
            glDrawArrays(GL_TRIANGLES, 0, 3);
        }
        NSMutableData *bits = [NSMutableData dataWithLength:(NSUInteger)pitch * height];
        uint8_t *pixels = bits.mutableBytes;
        glReadPixels(0, 0, width, height, GL_RGBA, GL_UNSIGNED_BYTE, pixels);
        GLenum glError = glGetError();
        if (glError != GL_NO_ERROR) {
            fprintf(stderr, "OpenGL error 0x%x\n", glError);
            return 1;
        }
        for (int y = 0; y < height / 2; y++) {
            uint8_t *top = pixels + y * pitch, *bottom = pixels + (height - 1 - y) * pitch;
            for (int x = 0; x < pitch; x++) {
                uint8_t swap = top[x];
                top[x] = bottom[x];
                bottom[x] = swap;
            }
        }
        CGDataProviderRef provider = CGDataProviderCreateWithCFData((__bridge CFDataRef)bits);
        CGImageRef cels = CGImageCreate(width, height, 8, 32, pitch, colorSpace,
                                       kCGImageAlphaPremultipliedLast | kCGBitmapByteOrder32Big,
                                       provider, NULL, true, kCGRenderingIntentDefault);
        CGImageDestinationRef out = CGImageDestinationCreateWithURL(
            (__bridge CFURLRef)[NSURL fileURLWithPath:@(argv[3])], CFSTR("public.png"), 1, NULL);
        if (!out || !cels) return 1;
        CGImageDestinationAddImage(out, cels, NULL);
        bool success = CGImageDestinationFinalize(out);
        CFRelease(out);
        CGImageRelease(cels);
        CGDataProviderRelease(provider);
        CGColorSpaceRelease(colorSpace);
        CGLReleaseContext(context);
        return success ? 0 : 1;
    }
}
