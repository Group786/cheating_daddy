import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import './index.css';

// --- Constants ---
const TRANSITION_DURATION = 800;
const ANIMATION_SPEED = 0.0005;
const GRADIENT_FLOW_SPEED = { x: 0.7, y: 0.5 };
const RADIAL_GRADIENT_SPEED = { x: 0.3, y: 0.4 };
const WAVE_INTENSITY = 5;
const OVERLAY_INTENSITY = [0.1, 0.05, 0.03];

const COLOR_SCHEMES = [
    [[25, 25, 35], [20, 20, 30], [30, 25, 40], [15, 15, 25], [35, 30, 45], [10, 10, 20]],
[[20, 25, 35], [15, 20, 30], [25, 30, 40], [10, 15, 25], [30, 35, 45], [5, 10, 20]],
[[25, 25, 25], [20, 20, 20], [30, 30, 30], [15, 15, 15], [35, 35, 35], [10, 10, 10]],
[[20, 30, 25], [15, 25, 20], [25, 35, 30], [10, 20, 15], [30, 40, 35], [5, 15, 10]],
[[30, 25, 20], [25, 20, 15], [35, 30, 25], [20, 15, 10], [40, 35, 30], [15, 10, 5]],
];

const SLIDES = [
    {
        icon: 'assets/onboarding/welcome.svg',
        title: 'Welcome to Cheating Daddy',
        content: 'Your AI assistant that listens and watches, then provides intelligent suggestions automatically during interviews and meetings.',
    },
{
    icon: 'assets/onboarding/security.svg',
    title: 'Completely Private',
    content: 'Invisible to screen sharing apps and recording software. Your secret advantage stays completely hidden from others.',
},
{
    icon: 'assets/onboarding/context.svg',
    title: 'Add Your Context',
    content: 'Share relevant information to help the AI provide better, more personalized assistance.',
    showTextarea: true,
},
{
    icon: 'assets/onboarding/customize.svg',
    title: 'Additional Features',
    content: '',
    showFeatures: true,
},
{
    icon: 'assets/onboarding/ready.svg',
    title: 'Ready to Go',
    content: 'Add your Gemini API key in settings and start getting AI-powered assistance in real-time.',
},
];

const FEATURES = [
    { icon: '🎨', text: 'Customize AI behavior and responses' },
{ icon: '📚', text: 'Review conversation history' },
{ icon: '🔧', text: 'Adjust capture settings and intervals' },
];

// --- Math Helpers ---
const easeInOutCubic = (t) => {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const interpolateColor = (color1, color2, progress) => {
    return [
        color1[0] + (color2[0] - color1[0]) * progress,
        color1[1] + (color2[1] - color1[1]) * progress,
        color1[2] + (color2[2] - color1[2]) * progress,
    ];
};

const interpolateColorSchemes = (scheme1, scheme2, progress) => {
    return scheme1.map((color1, index) =>
    interpolateColor(color1, scheme2[index], progress)
    );
};

const applyWaveEffect = (color, wave) => {
    return [
        clamp(color[0] + wave * WAVE_INTENSITY, 0, 255),
        clamp(color[1] + wave * WAVE_INTENSITY, 0, 255),
        clamp(color[2] + wave * WAVE_INTENSITY, 0, 255),
    ];
};

// --- Canvas Helpers ---
const calculateFlowPosition = (time, width, height) => {
    return {
        x: Math.sin(time * GRADIENT_FLOW_SPEED.x) * width * 0.3,
        y: Math.cos(time * GRADIENT_FLOW_SPEED.y) * height * 0.2,
    };
};

const calculateRadialCenter = (time, width, height) => {
    return {
        x: width * 0.5 + Math.sin(time * RADIAL_GRADIENT_SPEED.x) * width * 0.15,
        y: height * 0.5 + Math.cos(time * RADIAL_GRADIENT_SPEED.y) * height * 0.1,
    };
};

const createLinearGradient = (ctx, colors, time, width, height) => {
    const flow = calculateFlowPosition(time, width, height);
    const gradient = ctx.createLinearGradient(
        flow.x,
        flow.y,
        width + flow.x * 0.5,
        height + flow.y * 0.5
    );

    colors.forEach((color, index) => {
        const offset = index / (colors.length - 1);
        const wave = Math.sin(time + index * 0.3) * 0.05;
        const [r, g, b] = applyWaveEffect(color, wave);
        gradient.addColorStop(offset, `rgb(${r}, ${g}, ${b})`);
    });

    return gradient;
};

const createRadialOverlay = (ctx, colors, time, width, height) => {
    const center = calculateRadialCenter(time, width, height);
    const radius = Math.max(width, height) * 0.8;
    const gradient = ctx.createRadialGradient(
        center.x, center.y, 0,
        center.x, center.y, radius
    );

    gradient.addColorStop(
        0,
        `rgba(${colors[0][0] + 10}, ${colors[0][1] + 10}, ${colors[0][2] + 10}, ${OVERLAY_INTENSITY[0]})`
    );
    gradient.addColorStop(
        0.5,
        `rgba(${colors[2][0]}, ${colors[2][1]}, ${colors[2][2]}, ${OVERLAY_INTENSITY[1]})`
    );
    gradient.addColorStop(
        1,
        `rgba(${colors[colors.length - 1][0]}, ${colors[colors.length - 1][1]}, ${colors[colors.length - 1][2]}, ${OVERLAY_INTENSITY[2]})`
    );

    return gradient;
};

const drawLinearGradient = (ctx, gradient, width, height) => {
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
};

const drawRadialOverlay = (ctx, gradient, width, height) => {
    ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
};

// --- Storage Helpers ---
const storage = {
    saveContext: (context) => localStorage.setItem('customPrompt', context.trim()),
    markComplete: () => localStorage.setItem('onboardingCompleted', 'true'),
};

// --- Icon Components ---
const PreviousIcon = () => (
    <svg width="16px" height="16px" strokeWidth="2" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M15 6L9 12L15 18" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

const NextIcon = () => (
    <svg width="16px" height="16px" strokeWidth="2" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M9 6L15 12L9 18" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

// --- UI Components ---
const FeatureItem = ({ icon, text }) => (
    <div className="feature-item">
    <span className="feature-icon">{icon}</span>
    {text}
    </div>
);

const FeatureList = () => (
    <div className="feature-list">
    {FEATURES.map((feature, index) => (
        <FeatureItem key={index} icon={feature.icon} text={feature.text} />
    ))}
    </div>
);

const ContextTextarea = ({ value, onChange }) => (
    <textarea
    className="context-textarea"
    placeholder="Paste your resume, job description, or any relevant context here..."
    value={value}
    onChange={onChange}
    />
);

const SlideContent = ({ slide, contextText, onContextChange }) => (
    <div className="content-wrapper">
    <img className="slide-icon" src={slide.icon} alt={`${slide.title} icon`} />
    <div className="slide-title">{slide.title}</div>
    <div className="slide-content">{slide.content}</div>

    {slide.showTextarea && (
        <ContextTextarea value={contextText} onChange={onContextChange} />
    )}

    {slide.showFeatures && <FeatureList />}
    </div>
);

const ProgressDot = ({ active, onClick }) => (
    <div
    className={`dot ${active ? 'active' : ''}`}
    onClick={onClick}
    />
);

const ProgressDots = ({ current, total, onDotClick }) => (
    <div className="progress-dots">
    {Array.from({ length: total }, (_, i) => (
        <ProgressDot
        key={i}
        active={i === current}
        onClick={() => onDotClick(i)}
        />
    ))}
    </div>
);

const NavigationButton = ({ onClick, disabled, children }) => (
    <button className="nav-button" onClick={onClick} disabled={disabled}>
    {children}
    </button>
);

const Navigation = ({ currentSlide, totalSlides, onPrev, onNext, onComplete, onDotClick }) => {
    const isLastSlide = currentSlide === totalSlides - 1;

    return (
        <div className="navigation">
        <NavigationButton onClick={onPrev} disabled={currentSlide === 0}>
        <PreviousIcon />
        </NavigationButton>

        <ProgressDots
        current={currentSlide}
        total={totalSlides}
        onDotClick={onDotClick}
        />

        <NavigationButton onClick={isLastSlide ? onComplete : onNext}>
        {isLastSlide ? 'Get Started' : <NextIcon />}
        </NavigationButton>
        </div>
    );
};

// --- Custom Hooks ---
const useCanvas = (canvasRef) => {
    const ctxRef = useRef(null);

    const resizeCanvas = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const rect = canvas.parentNode.getBoundingClientRect();
        canvas.width = rect.width;
        canvas.height = rect.height;
    }, [canvasRef]);

    const getContext = useCallback(() => {
        if (!ctxRef.current && canvasRef.current) {
            ctxRef.current = canvasRef.current.getContext('2d');
        }
        return ctxRef.current;
    }, [canvasRef]);

    return { resizeCanvas, getContext };
};

const useColorTransition = (currentSlide) => {
    const [isTransitioning, setIsTransitioning] = useState(false);
    const [transitionStartTime, setTransitionStartTime] = useState(0);
    const [previousColorScheme, setPreviousColorScheme] = useState(null);

    const getCurrentColors = useCallback((timestamp) => {
        const currentColors = COLOR_SCHEMES[currentSlide];

        if (!isTransitioning || !previousColorScheme) {
            return currentColors;
        }

        const elapsed = timestamp - transitionStartTime;
        const progress = Math.min(elapsed / TRANSITION_DURATION, 1);
        const easedProgress = easeInOutCubic(progress);

        if (progress >= 1) {
            setIsTransitioning(false);
            setPreviousColorScheme(null);
            return currentColors;
        }

        return interpolateColorSchemes(previousColorScheme, currentColors, easedProgress);
    }, [currentSlide, isTransitioning, previousColorScheme, transitionStartTime]);

    const startTransition = useCallback((newSlide) => {
        setPreviousColorScheme(COLOR_SCHEMES[currentSlide]);
        setIsTransitioning(true);
        setTransitionStartTime(performance.now());
    }, [currentSlide]);

    return { getCurrentColors, startTransition };
};

const useGradientAnimation = (canvasRef, getContext, getCurrentColors) => {
    const animationIdRef = useRef(null);

    const drawFrame = useCallback((timestamp) => {
        const ctx = getContext();
        const canvas = canvasRef.current;
        if (!ctx || !canvas) return;

        const { width, height } = canvas;
        const time = timestamp * ANIMATION_SPEED;
        const colors = getCurrentColors(timestamp);

        // Draw linear gradient
        const linearGradient = createLinearGradient(ctx, colors, time, width, height);
        drawLinearGradient(ctx, linearGradient, width, height);

        // Draw radial overlay
        const radialGradient = createRadialOverlay(ctx, colors, time, width, height);
        drawRadialOverlay(ctx, radialGradient, width, height);

        animationIdRef.current = requestAnimationFrame(drawFrame);
    }, [canvasRef, getContext, getCurrentColors]);

    const start = useCallback(() => {
        if (!animationIdRef.current) {
            animationIdRef.current = requestAnimationFrame(drawFrame);
        }
    }, [drawFrame]);

    const stop = useCallback(() => {
        if (animationIdRef.current) {
            cancelAnimationFrame(animationIdRef.current);
            animationIdRef.current = null;
        }
    }, []);

    return { start, stop };
};

const useSlideNavigation = (totalSlides, startTransition, onComplete, contextText) => {
    const [currentSlide, setCurrentSlide] = useState(0);

    const completeOnboarding = useCallback(() => {
        if (contextText.trim()) {
            storage.saveContext(contextText);
        }
        storage.markComplete();
        onComplete();
    }, [contextText, onComplete]);

    const goToSlide = useCallback((index) => {
        if (index !== currentSlide && index >= 0 && index < totalSlides) {
            startTransition(index);
            setCurrentSlide(index);
        }
    }, [currentSlide, totalSlides, startTransition]);

    const nextSlide = useCallback(() => {
        if (currentSlide < totalSlides - 1) {
            goToSlide(currentSlide + 1);
        } else {
            completeOnboarding();
        }
    }, [currentSlide, totalSlides, goToSlide, completeOnboarding]);

    const prevSlide = useCallback(() => {
        if (currentSlide > 0) {
            goToSlide(currentSlide - 1);
        }
    }, [currentSlide, goToSlide]);

    return { currentSlide, nextSlide, prevSlide, goToSlide, completeOnboarding };
};

// --- Main Component ---
export const OnboardingView = ({
    onComplete = () => {},
                               onClose = () => {},
}) => {
    const [contextText, setContextText] = useState('');
    const canvasRef = useRef(null);

    const { resizeCanvas, getContext } = useCanvas(canvasRef);
    const { getCurrentColors, startTransition } = useColorTransition(0);
    const { start, stop } = useGradientAnimation(canvasRef, getContext, getCurrentColors);
    const { currentSlide, nextSlide, prevSlide, goToSlide, completeOnboarding } = useSlideNavigation(
        SLIDES.length,
        startTransition,
        onComplete,
        contextText
    );

    // Update transition hook with current slide
    const { getCurrentColors: getCurrentColorsWithSlide } = useColorTransition(currentSlide);

    useEffect(() => {
        resizeCanvas();
        start();
        window.addEventListener('resize', resizeCanvas);

        return () => {
            stop();
            window.removeEventListener('resize', resizeCanvas);
        };
    }, [resizeCanvas, start, stop]);

    const handleContextInput = useCallback((e) => {
        setContextText(e.target.value);
    }, []);

    const currentSlideData = SLIDES[currentSlide];

    return (
        <div className="onboarding-container">
        <canvas ref={canvasRef} className="gradient-canvas" />

        <SlideContent
        slide={currentSlideData}
        contextText={contextText}
        onContextChange={handleContextInput}
        />

        <Navigation
        currentSlide={currentSlide}
        totalSlides={SLIDES.length}
        onPrev={prevSlide}
        onNext={nextSlide}
        onComplete={completeOnboarding}
        onDotClick={goToSlide}
        />
        </div>
    );
};
